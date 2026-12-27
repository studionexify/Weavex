/** The Nexify logo, flattened from the brand SVG: x and y in tenths of a drawing unit, y down. Each group is one drawn part; a second loop in it is a hole. */
const PARTS = [
  ['381 64 361 78 342 92 323 108 304 126 291 117 276 109 263 104 248 100 233 99 220 99 206 101 193 106 184 110 175 116 157 129 141 147 128 166 120 184 112 205 106 226 102 250 100 271 98 293 98 332 99 370 101 401 105 432 109 463 114 492 122 526 130 559 140 592 153 629 155 639 154 649 152 658 149 666 143 674 138 679 131 684 123 688 114 690 105 691 98 690 89 688 81 684 74 679 69 673 64 667 61 661 56 648 45 613 34 577 24 539 17 502 10 465 5 426 2 388 0 349 0 312 1 275 4 246 8 219 14 192 22 166 31 142 43 119 56 97 73 76 91 57 111 41 131 28 153 17 175 9 200 3 223 1 246 2 271 5 294 12 317 21 340 33 361 47'],
  ['593 39 591 32 588 24 583 18 577 12 569 6 562 3 553 1 545 0 538 1 522 4 486 14 454 25 424 39 395 55 367 73 340 93 316 115 292 138 271 163 252 189 235 217 221 245 208 273 198 302 189 333 182 364 178 395 176 426 176 458 178 489 183 523 188 546 196 568 206 590 219 612 232 629 249 645 262 654 275 662 289 668 303 672 316 675 329 676 346 676 361 673 377 669 391 663 404 656 417 647 429 636 441 624 451 612 460 598 469 579 477 558 483 539 488 511 492 486 494 445 495 411 495 377 492 344 489 311 483 274 477 245 470 215 460 185 451 164 440 142 466 128 494 115 525 104 561 95 572 90 583 81 587 75 590 68 593 61 594 54 594 47', '394 471 391 502 387 517 384 529 379 540 374 551 368 558 362 565 353 572 347 575 339 577 331 578 322 576 315 571 306 564 300 557 289 536 281 514 276 482 274 452 274 421 277 389 283 359 292 328 305 295 322 262 332 246 343 231 356 214 362 207 363 207 373 235 381 264 387 292 393 329 396 365 397 401 397 436'],
  ['731 561 747 560 762 556 777 551 791 543 803 534 814 523 823 511 832 497 888 538 879 556 868 573 855 588 840 601 823 613 806 622 787 629 768 634 747 637 724 637 703 635 683 631 663 624 644 615 626 604 610 592 596 578 584 562 573 545 565 527 559 507 555 486 553 465 554 442 556 421 560 401 567 382 575 364 586 347 597 332 611 318 627 306 642 297 660 289 677 283 695 279 714 277 733 277 752 279 770 282 787 287 803 294 818 303 832 313 844 324 855 337 864 352 872 367 879 388 883 409 884 427 884 470 600 471 600 477 611 478 621 480 629 484 635 490 643 500 653 522 659 531 666 540 674 547 684 553 698 557 713 560', '802 401 799 391 793 383 787 375 779 369 771 363 762 359 751 356 740 354 729 354 718 355 706 357 695 360 684 365 674 371 665 378 656 386 649 395 645 400 646 400'],
  ['926 632 1015 458 926 284 1004 284 1054 382 1104 284 1182 284 1093 458 1182 632 1104 632 1054 535 1004 632'],
  ['1250 284 1320 284 1320 632 1250 632'],
  ['1429 365 1429 360 1426 355 1423 351 1419 348 1412 347 1391 347 1391 284 1429 284 1429 238 1430 223 1434 204 1440 187 1445 179 1451 172 1457 165 1464 160 1472 155 1481 151 1490 147 1501 145 1522 142 1570 143 1570 212 1536 213 1527 214 1520 217 1513 221 1507 226 1503 233 1501 243 1498 260 1498 284 1544 285 1544 346 1527 347 1459 347 1459 354 1468 355 1476 357 1483 360 1489 365 1495 373 1498 384 1498 632 1429 632'],
  ['1679 284 1753 567 1827 284 1899 284 1806 642 1782 734 1776 751 1769 766 1759 784 1745 800 1731 814 1714 824 1704 829 1692 832 1681 835 1669 836 1657 836 1647 834 1635 832 1623 828 1613 824 1603 817 1594 811 1585 803 1578 794 1571 785 1566 775 1562 764 1558 750 1555 736 1555 720 1556 706 1559 692 1563 678 1570 664 1578 652 1587 639 1599 627 1611 616 1625 607 1640 599 1655 593 1671 588 1685 586 1608 284', '1664 761 1671 761 1679 758 1686 754 1692 748 1699 741 1705 733 1710 723 1714 713 1736 640 1733 639 1726 639 1708 641 1694 645 1682 649 1671 655 1661 661 1653 668 1646 677 1640 686 1636 695 1632 707 1631 720 1632 731 1635 741 1640 749 1646 756 1654 760'],
  ['1285 145 1294 145 1303 148 1310 151 1316 156 1321 162 1325 170 1327 178 1328 187 1327 196 1325 204 1321 212 1316 218 1310 223 1303 227 1295 229 1286 230 1277 230 1268 227 1261 224 1255 219 1250 213 1245 205 1243 197 1242 188 1243 179 1245 171 1249 163 1254 157 1260 151 1267 148 1276 145'],
].map(g => g.map(s => Float32Array.from(s.split(' '), v => Number(v) / 10)))
export const WIDE = 189.9, HIGH = 83.59, PAD = 8, STEP = 0.5, NX = Math.ceil((WIDE + 2 * PAD) / STEP) + 1, NY = Math.ceil((HIGH + 2 * PAD) / STEP) + 1
export const LOGO_MIN = 30, LOGO_MAX = 50

let field: Float32Array | null = null
/** Distance from the logo's edge on a grid, below 0 inside it. Worked out once. */
function distance() {
  if (field) return field
  const f = new Float32Array(NX * NY).fill(PAD), hit = new Uint8Array(NX * NY)
  for (const part of PARTS) {
    const odd = new Uint8Array(NX * NY)
    for (const o of part) for (let i = 0, k = o.length - 2; i < o.length; k = i, i += 2) {
      const ax = o[k], ay = o[k + 1], bx = o[i], by = o[i + 1], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1
      const col = (v: number) => Math.max(0, Math.min(NX - 1, Math.round((v + PAD) / STEP))), row = (v: number) => Math.max(0, Math.min(NY - 1, Math.round((v + PAD) / STEP)))
      for (let r = row(Math.min(ay, by) - PAD); r <= row(Math.max(ay, by) + PAD); r++) for (let c = col(Math.min(ax, bx) - PAD); c <= col(Math.max(ax, bx) + PAD); c++) {
        const x = c * STEP - PAD, y = r * STEP - PAD, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)), e = Math.hypot(x - ax - t * dx, y - ay - t * dy)
        if (e < f[r * NX + c]) f[r * NX + c] = e
      }
      for (let r = row(Math.min(ay, by)) ; r <= row(Math.max(ay, by)); r++) {
        const y = r * STEP - PAD
        if ((ay > y) !== (by > y)) { const x = ax + ((y - ay) / dy) * dx; for (let c = Math.max(0, Math.ceil((x + PAD) / STEP)); c < NX; c++) odd[r * NX + c] ^= 1 }
      }
    }
    for (let i = 0; i < odd.length; i++) hit[i] |= odd[i]
  }
  for (let i = 0; i < f.length; i++) if (hit[i]) f[i] = -f[i]
  return field = f
}

/** Closed lines that run `off` mm outside the logo at this width in mm, centred, and mirrored so it reads from below. */
export function around(width: number, off: number): Float32Array[] {
  const f = distance(), k = width / WIDE, iso = Math.min(PAD - STEP, off / k), next = new Map<number, number>(), spot = new Map<number, [number, number]>()
  // marching squares: every grid edge that crosses the level has a number, and leads on to the next one
  const cut = (c: number, r: number, up: number) => {
    const id = 2 * (r * NX + c) + up, a = f[r * NX + c], b = f[(r + up) * NX + c + 1 - up], t = (iso - a) / (b - a)
    spot.set(id, [c + (up ? 0 : t), r + (up ? t : 0)]); return id
  }
  for (let r = 0; r + 1 < NY; r++) for (let c = 0; c + 1 < NX; c++) {
    const a = f[r * NX + c] < iso, b = f[r * NX + c + 1] < iso, d = f[(r + 1) * NX + c + 1] < iso, e = f[(r + 1) * NX + c] < iso
    if (a === b && b === d && d === e) continue
    const go = [[a, b, c, r, 0], [b, d, c + 1, r, 1], [d, e, c, r + 1, 0], [e, a, c, r, 1]] as const, into: number[] = [], out: number[] = []
    for (const [p, q, x, y, up] of go) if (p !== q) (p ? out : into).push(cut(x, y, up))
    into.forEach((id, i) => next.set(out[i], id))
  }
  const loops: Float32Array[] = []
  while (next.size) {
    const start = next.keys().next().value!, pts: number[] = []; let at = start
    while (next.has(at)) { const [x, y] = spot.get(at)!, to = next.get(at)!; pts.push(-(x * STEP - PAD - WIDE / 2) * k, -(y * STEP - PAD - HIGH / 2) * k); next.delete(at); at = to }
    // too small to hold a line, so it stays part of the hollow
    if (pts.length > 24) loops.push(Float32Array.from(pts))
  }
  return loops
}

/** Where the logo goes on a foot made of these outlines, or null if none can hold it at its smallest. */
export function placeLogo(feet: Float32Array[], margin: number) {
  let best = { x: 0, y: 0, angle: 0, width: 0, foot: 0 }
  for (const [foot, o] of feet.entries()) {
    // middle of the area, wherever the points of the outline crowd together
    let x = 0, y = 0, area = 0; const m = o.length / 2
    for (let i = 0, j = m - 1; i < m; j = i++) { const w = o[2 * j] * o[2 * i + 1] - o[2 * i] * o[2 * j + 1]; area += w; x += (o[2 * j] + o[2 * i]) * w; y += (o[2 * j + 1] + o[2 * i + 1]) * w }
    x /= 3 * area; y /= 3 * area
    for (let q = 0; q < 12; q++) { // level if it fits so, else turned
      const angle = (q * Math.PI) / 12, c = Math.cos(angle), s = Math.sin(angle); let room = Infinity
      for (let i = 0; i < m; i++) { const u = o[2 * i] - x, v = o[2 * i + 1] - y; room = Math.min(room, Math.max(Math.abs(u * c + v * s) - margin, (Math.abs(v * c - u * s) - margin) * (WIDE / HIGH))) }
      if (2 * room > best.width + 0.5) best = { x, y, angle, width: 2 * room, foot }
      if (best.width >= LOGO_MIN) break
    }
    if (best.width >= LOGO_MIN) break
  }
  return { ...best, fits: best.width >= LOGO_MIN, room: best.width, width: Math.max(LOGO_MIN, Math.min(LOGO_MAX, best.width * 0.7)) }
}
