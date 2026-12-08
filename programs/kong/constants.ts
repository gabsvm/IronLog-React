export const KONG_4DAY_ID = 'kong_4day_v1';
export const KONG_4DAY_SYSTEM_ID = 'kong_4day';

export const isKongSystemId = (systemId?: string | null): boolean =>
    systemId === KONG_4DAY_SYSTEM_ID || systemId === KONG_4DAY_ID;

export const getKongBlockSummaryForWeek = (
    globalWeek: number,
): { block: { number: 1 | 2 | 3 }; blockWeek: number } => {
    const week = Math.max(1, Math.min(12, Math.floor(globalWeek || 1)));
    const number = (week <= 4 ? 1 : week <= 8 ? 2 : 3) as 1 | 2 | 3;
    const start = (number - 1) * 4 + 1;
    return { block: { number }, blockWeek: week - start + 1 };
};
