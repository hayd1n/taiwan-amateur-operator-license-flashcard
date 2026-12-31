<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import type { Snippet } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.js';

	interface Props {
		back: string;
		/** 攔截返回，例如從回看題目返回結果。 */
		onback?: () => void;
		backLabel: string;
		children?: Snippet;
		end?: Snippet;
	}
	let { back, onback, backLabel, children, end }: Props = $props();
</script>

<header class="sticky top-0 z-20 bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
	<div class="page grid h-14 grid-cols-[2.75rem_1fr_2.75rem] items-center">
		<Button
			variant="ghost"
			size="icon"
			href={back}
			onclick={(event: MouseEvent) => {
				if (!onback) return;
				event.preventDefault();
				onback();
			}}
			aria-label={backLabel}
			class="-ml-2 size-11"
		>
			<ChevronLeft class="size-6" />
		</Button>
		<div class="text-center">{@render children?.()}</div>
		<div class="flex justify-end">{@render end?.()}</div>
	</div>
</header>
