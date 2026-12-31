"""把 NCC 官方題庫 PDF 轉成 App 使用的 JSON 與圖片。

用法：python import_bank.py 一等.pdf 二等.pdf 三等.pdf
需要 PyMuPDF（pip install pymupdf）。任何一項驗證失敗都會中止，不寫出檔案。
"""

import hashlib
import json
import re
import sys
import unicodedata
from pathlib import Path

import fitz

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "src/lib/data"
FIGURES = ROOT / "static/figures"

SECTIONS = ["law", "operating", "system", "safety", "emc", "interference"]
FIGURE_RE = re.compile(r"圖\s*([TGE]\s?\d*-\d)")
# 每個題組結尾後面緊接下一章標題。
CHAPTER_RE = re.compile(
    r"\n\s*(?:無線電規章與相關法規|無線電通訊方法|無線電系統原理|無線電相關安全防護"
    r"|電磁相容性技術|射頻干擾的預防與排除)(?:題庫)?\s*(?=\n|$)"
)
EXPECTED_FIGURE_QUESTIONS = {1: 31, 2: 5, 3: 12}
# 題號後的句點偶爾遺漏（二等系統原理 77），因此句點可省略，但其後必須是空白。
HEADER_RE = re.compile(r"^\s*-?\s*[（(]\s*([1-4])\s*[)）]\s*(\d{1,3})(?:\s*[.．、]|(?=\s))", re.M)


def fail(message):
    sys.exit(f"匯入中止：{message}")


def clean(text):
    """合併 PDF 換行。中文之間不留空白，中文與英數之間固定一個空白。"""
    text = unicodedata.normalize("NFC", text).replace("\u3000", " ")
    text = re.sub(r"\s+", " ", text).strip()
    cjk = r"[\u3400-\u9fff\u3001-\u303f\uff00-\uffef]"
    text = re.sub(rf"(?<={cjk}) (?={cjk})", "", text)
    han = r"[\u3400-\u9fff]"
    text = re.sub(rf"({han})(?=[A-Za-z0-9])", r"\1 ", text)
    text = re.sub(rf"([A-Za-z0-9])(?={han})", r"\1 ", text)
    text = re.sub(r"\s+([?？,，。、)）])", r"\1", text)
    text = re.sub(r"([(（])\s+", r"\1", text)
    return re.sub(r"\?$", "？", text)


def page_text(page):
    """移除單獨成行的頁碼。"""
    lines = page.get_text().split("\n")
    number = str(page.number + 1)
    return "\n".join(line for line in lines if line.strip() != number)


def split_options(body):
    """依序尋找行首的 (1)–(4)。"""
    marks, position = [], 0
    for n in "1234":
        mark = re.compile(rf"^\s*[（(]\s*{n}\s*[)）]", re.M).search(body, position)
        if not mark:
            return None
        marks.append(mark)
        position = mark.end()
    ends = [m.start() for m in marks[1:]] + [len(body)]
    return body[: marks[0].start()], [body[m.end() : e] for m, e in zip(marks, ends)]


def find_headers(text, counts, level):
    """題號必須連續；選項開頭是數字時也會像題號，所以要求前一題已有完整選項。"""
    found, section, expected, previous_end = [], 0, 1, None
    for match in HEADER_RE.finditer(text):
        if section == len(SECTIONS):
            break
        if int(match[2]) != expected:
            continue
        if previous_end is not None and not split_options(text[previous_end : match.start()]):
            continue
        found.append((SECTIONS[section], expected, match))
        previous_end = match.end()
        expected += 1
        if expected > counts[section]:
            section, expected = section + 1, 1
    if section != len(SECTIONS):
        fail(f"{level} 等在 {SECTIONS[section]} 第 {expected} 題中斷")
    return found


def extract_figures(doc, level):
    """圖片下方（或同頁）的圖號標籤決定圖片名稱。"""
    figures = {}
    for page in doc:
        images = [i for i in page.get_images(full=True) if i[2] >= 280 and page.number > 0]
        for image in images:
            rect = page.get_image_rects(image[0])[0]
            captions = []
            for x0, y0, x1, y1, line, *_ in page.get_text("blocks"):
                for row in line.split("\n"):
                    hit = re.fullmatch(r"\s*圖\s*([TGE]\s?\d*-\d)\s*", row)
                    if hit:
                        captions.append((abs(y0 - rect.y1), hit[1].replace(" ", "")))
            if captions:
                name = min(captions)[1]
            else:
                # 沒有圖號標籤時，圖片屬於正上方那一題。
                above = [
                    (line["bbox"][1], hit[1].replace(" ", ""))
                    for block in page.get_text("dict")["blocks"]
                    for line in block.get("lines", [])
                    if line["bbox"][1] < rect.y0 + 5
                    and (hit := FIGURE_RE.search("".join(span["text"] for span in line["spans"])))
                ]
                if above:
                    name = max(above)[1]
                else:
                    # 圖片在頁首，題目在前一頁末尾。
                    previous = FIGURE_RE.findall(doc[page.number - 1].get_text())
                    if not previous:
                        fail(f"{level} 等第 {page.number + 1} 頁圖片無法判定圖號")
                    name = previous[-1].replace(" ", "")
            data = doc.extract_image(image[0])
            old = figures.get(name)
            if old and old["image"] != data["image"]:
                fail(f"圖 {name} 有兩個不同版本")
            figures[name] = data
    return figures


def trim(pixmap, margin=12):
    """裁掉四周白邊，讓圖在手機上盡量放大。"""
    gray = fitz.Pixmap(fitz.csGRAY, pixmap)
    w, h, stride, data = gray.width, gray.height, gray.stride, gray.samples
    rows = [y for y in range(h) if min(data[y * stride : y * stride + w]) < 200]
    columns = [x for x in range(w) if min(data[x::stride]) < 200]
    left, right = max(columns[0] - margin, 0), min(columns[-1] + margin + 1, w)
    top, bottom = max(rows[0] - margin, 0), min(rows[-1] + margin + 1, h)
    source = fitz.Pixmap(fitz.csRGB, pixmap)
    source.set_origin(0, 0)
    result = fitz.Pixmap(fitz.csRGB, fitz.IRect(left, top, right, bottom))
    result.copy(source, result.irect)
    result.set_origin(0, 0)
    return result


def import_level(path):
    doc = fitz.open(path)
    pages = [page_text(p) for p in doc]
    intro = re.sub(r"\s", "", pages[1])
    level = {"一": 1, "二": 2, "三": 3}[re.search(r"([一二三])等業餘", intro)[1]]
    counts = [int(n) for n in re.findall(r"題庫共(\d+)題", intro)]
    if len(counts) != len(SECTIONS):
        fail(f"{path.name} 的重要須知讀不到六個題組題數")
    text = "\n".join(pages)
    edition = re.search(r"中華民國\s*(\d+)\s*年\s*(\d+)\s*月\)\s*([一二三四五六七八九十]+)版", text)
    if not edition:
        fail(f"{path.name} 讀不到版次")

    figures = extract_figures(doc, level)
    headers = find_headers(text, counts, level)
    questions = []
    for i, (section, number, match) in enumerate(headers):
        end = headers[i + 1][2].start() if i + 1 < len(headers) else len(text)
        body = text[match.end() : end]
        if i + 1 == len(headers):
            body = re.split(r"\n\s*國家通訊傳播委員會", body)[0]
        if number == counts[SECTIONS.index(section)]:
            body = CHAPTER_RE.split(body)[0]
        parts = split_options(body)
        label = f"{level}-{section}-{number:03d}"
        if not parts:
            fail(f"{label} 沒有四個選項")
        stem, options = parts
        figure = FIGURE_RE.search(stem)
        figure = figure[1].replace(" ", "") if figure else None
        # 圖下方的標籤會混入題幹，只保留題目本身。
        stem = re.sub(r"\n\s*圖\s*[TGE]\s?\d*-\d\s*(?=\n|$)", "", stem)
        question = {
            "id": label,
            "section": section,
            "number": number,
            "text": clean(stem),
            "options": [clean(o) for o in options],
            "answer": int(match[1]) - 1,
        }
        if not question["text"] or not all(question["options"]):
            fail(f"{label} 有空白內容")
        if max(map(len, question["options"])) > 150 or len(question["text"]) > 200:
            fail(f"{label} 內容過長，可能混入其他文字")
        if any("題庫" in option for option in question["options"]):
            fail(f"{label} 的選項混入章節標題")
        if figure:
            if figure not in figures:
                fail(f"{label} 找不到圖 {figure}")
            question["figure"] = figure
        content = json.dumps([question["text"], question["options"], question["answer"], figure], ensure_ascii=False)
        question["hash"] = hashlib.sha256(content.encode()).hexdigest()[:12]
        questions.append(question)

    if len({q["id"] for q in questions}) != sum(counts):
        fail(f"{level} 等題數不符")
    with_figure = [q for q in questions if "figure" in q]
    if len(with_figure) != EXPECTED_FIGURE_QUESTIONS[level]:
        fail(f"{level} 等圖題數為 {len(with_figure)}，預期 {EXPECTED_FIGURE_QUESTIONS[level]}")
    if {q["figure"] for q in with_figure} != set(figures):
        fail(f"{level} 等圖片與題目引用不一致")

    bank = {
        "level": level,
        "version": hashlib.sha256("".join(q["hash"] for q in questions).encode()).hexdigest()[:12],
        "edition": f"民國 {edition[1]} 年 {edition[2]} 月{edition[3]}版",
        "source": unicodedata.normalize("NFC", path.name),
        "sourceSha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "questions": questions,
    }
    return bank, figures


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    results = [import_level(Path(p)) for p in sys.argv[1:]]
    if sorted(bank["level"] for bank, _ in results) != [1, 2, 3]:
        fail("需要一、二、三等各一份")

    DATA.mkdir(parents=True, exist_ok=True)
    FIGURES.mkdir(parents=True, exist_ok=True)
    sizes = {}
    for bank, figures in results:
        for name, data in figures.items():
            pixmap = fitz.Pixmap(data["image"])
            if pixmap.alpha:
                pixmap = fitz.Pixmap(pixmap, 0)
            pixmap = trim(pixmap)
            pixmap.save(FIGURES / f"{name}.png")
            sizes[name] = {"width": pixmap.width, "height": pixmap.height}
        target = DATA / f"class{bank['level']}.json"
        target.write_text(json.dumps(bank, ensure_ascii=False, indent="\t") + "\n", encoding="utf-8")
        print(f"{bank['level']} 等：{len(bank['questions'])} 題，{len(figures)} 張圖，{bank['edition']}")
    (DATA / "figures.json").write_text(json.dumps(sizes, indent="\t", sort_keys=True) + "\n", encoding="utf-8")


main()
