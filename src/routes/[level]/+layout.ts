import { error } from '@sveltejs/kit';
import { parseLevel } from '#lib/domain/rules.js';
import type { LayoutLoad } from './$types';

export const load: LayoutLoad = ({ params }) => {
	const level = parseLevel(params.level);
	if (!level) error(404, '找不到這個等級');
	return { level };
};
