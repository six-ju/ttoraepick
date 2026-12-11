// 가격 기록 [[날짜, 가격], ...]. 바뀐 날만 남겨서 목록 한 번에 상품당 한 행만 읽게 함(무료 DB 한도)

export function addPoint(hist, day, price) {
    const last = hist[hist.length - 1];
    if (last && last[0] === day) return [...hist.slice(0, -1), [day, price]];
    return last && last[1] === price ? hist : [...hist, [day, price]];
}

export function view({ id, url, host, name, image, status, reason, checked, added, hist }) {
    const h = JSON.parse(hist);
    const prices = h.map((x) => x[1]);
    return { id, url, host, name, image, status, reason, checked, added, hist: h, first: prices[0], price: prices[prices.length - 1], min: Math.min(...prices), max: Math.max(...prices) };
}
