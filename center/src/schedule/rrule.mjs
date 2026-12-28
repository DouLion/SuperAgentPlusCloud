// 定时规则：RFC 5545 的一个子集，口径对齐 DSH 自动化任务（DTSTART + RRULE 两行）。
//
// 为什么自己写：项目不引入第三方依赖，而实际需要支持的只有「每天/每周/每月几点」这一档，
// 完整 rrule 库是几百 KB 换一个用不上的能力。时区换算用 Node 自带的 Intl，不装时区数据库。

import { codedError } from '../db/json.mjs';

const FREQS = new Set(['DAILY', 'WEEKLY', 'MONTHLY']);
const WEEKDAY_INDEX = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const WEEKDAY_TEXT = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

/** 单个时区的格式化器缓存：Intl 构造不便宜，规则解析会反复用。 */
const FORMATTERS = new Map();

function formatterFor(timeZone) {
  let formatter = FORMATTERS.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    FORMATTERS.set(timeZone, formatter);
  }
  return formatter;
}

/** 校验时区名；非法时区直接报错，不让它悄悄退成 UTC。 */
export function assertTimeZone(timeZone) {
  const name = String(timeZone ?? '').trim() || 'UTC';
  try {
    formatterFor(name).format(new Date());
  } catch {
    throw codedError('SCHEDULE_TIMEZONE_INVALID', `无法识别的时区：${name}`, 400);
  }
  return name;
}

/** 某时刻在给定时区的偏移（毫秒）。 */
function offsetMs(timeZone, instant) {
  const parts = formatterFor(timeZone).formatToParts(instant);
  const map = {};
  for (const part of parts) map[part.type] = part.value;
  const asUtc = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    Number(map.hour) % 24,
    Number(map.minute),
    Number(map.second),
  );
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** 墙上时间（当地日历时间）→ UTC 时刻。DST 边界多收敛一次。 */
function wallToUtc(timeZone, wall) {
  const guess = Date.UTC(wall.y, wall.m, wall.d, wall.H, wall.M, wall.S);
  let instant = guess - offsetMs(timeZone, new Date(guess));
  const refined = guess - offsetMs(timeZone, new Date(instant));
  if (refined !== instant) instant = refined;
  return new Date(instant);
}

/** UTC 时刻 → 墙上时间。 */
function utcToWall(timeZone, instant) {
  const shifted = new Date(instant.getTime() + offsetMs(timeZone, instant));
  return {
    y: shifted.getUTCFullYear(),
    m: shifted.getUTCMonth(),
    d: shifted.getUTCDate(),
    H: shifted.getUTCHours(),
    M: shifted.getUTCMinutes(),
    S: shifted.getUTCSeconds(),
  };
}

/** 解析 DTSTART 的值：`20260101T090000`、`20260101T0900`、`20260101`。 */
function parseDateTimeValue(text) {
  const raw = String(text ?? '').trim();
  const utc = /Z$/i.test(raw);
  const body = utc ? raw.slice(0, -1) : raw;
  const match = body.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?)?$/);
  if (!match) {
    throw codedError('SCHEDULE_DTSTART_INVALID', `无法解析 DTSTART：${raw}`, 400);
  }
  return {
    y: Number(match[1]),
    m: Number(match[2]) - 1,
    d: Number(match[3]),
    H: Number(match[4] ?? 0),
    M: Number(match[5] ?? 0),
    S: Number(match[6] ?? 0),
    utc,
  };
}

/** 解析 `BYDAY=MO,WE,FR` 或 `BYDAY=1MO,-1FR`。 */
function parseByDay(text) {
  const out = [];
  for (const piece of String(text).split(',')) {
    const token = piece.trim().toUpperCase();
    if (!token) continue;
    const match = token.match(/^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/);
    if (!match) {
      throw codedError('SCHEDULE_BYDAY_INVALID', `无法解析 BYDAY：${token}`, 400);
    }
    out.push({ ordinal: match[1] ? Number(match[1]) : null, day: WEEKDAY_INDEX[match[2]] });
  }
  if (!out.length) throw codedError('SCHEDULE_BYDAY_INVALID', 'BYDAY 不能为空', 400);
  return out;
}

/** 解析逗号分隔的整数列表（BYHOUR / BYMINUTE / BYMONTHDAY）。 */
function parseIntList(text, label, { min, max }) {
  const out = [];
  for (const piece of String(text).split(',')) {
    const token = piece.trim();
    if (!token) continue;
    const value = Number(token);
    if (!Number.isInteger(value) || value < min || value > max) {
      throw codedError('SCHEDULE_PART_INVALID', `${label} 取值非法：${token}`, 400);
    }
    out.push(value);
  }
  return [...new Set(out)].sort((a, b) => a - b);
}

/**
 * 解析两行规则文本（DTSTART + RRULE）。
 * @param {string} text
 * @param {{ timezone?: string }} [options] 未在 DTSTART 里写 TZID 时使用
 */
export function parseSchedule(text, options = {}) {
  const raw = String(text ?? '').trim();
  if (!raw) throw codedError('SCHEDULE_REQUIRED', '缺少定时规则', 400);

  let dtstartLine = '';
  let ruleLine = '';
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const upper = trimmed.toUpperCase();
    if (upper.startsWith('DTSTART')) dtstartLine = trimmed;
    else if (upper.startsWith('RRULE')) ruleLine = trimmed.replace(/^RRULE\s*:\s*/i, '');
  }
  if (!dtstartLine) throw codedError('SCHEDULE_DTSTART_REQUIRED', '规则缺少 DTSTART 行', 400);
  if (!ruleLine) throw codedError('SCHEDULE_RRULE_REQUIRED', '规则缺少 RRULE 行', 400);

  const tzid = dtstartLine.match(/;\s*TZID\s*=\s*([^;:]+)/i)?.[1];
  const valueText = dtstartLine.slice(dtstartLine.indexOf(':') + 1).trim();
  const start = parseDateTimeValue(valueText);
  const timezone = start.utc
    ? 'UTC'
    : assertTimeZone(tzid || options.timezone || 'UTC');

  const parts = {};
  for (const piece of ruleLine.split(';')) {
    const [key, value] = piece.split('=');
    if (!key || value === undefined) continue;
    parts[key.trim().toUpperCase()] = value.trim();
  }

  const freq = String(parts.FREQ ?? '').toUpperCase();
  if (!FREQS.has(freq)) {
    throw codedError(
      'SCHEDULE_FREQ_INVALID',
      `暂不支持 FREQ=${parts.FREQ ?? '（空）'}，可选 DAILY / WEEKLY / MONTHLY`,
      400,
    );
  }

  const interval = parts.INTERVAL === undefined ? 1 : Number(parts.INTERVAL);
  if (!Number.isInteger(interval) || interval < 1 || interval > 366) {
    throw codedError('SCHEDULE_INTERVAL_INVALID', 'INTERVAL 必须是 1–366 的整数', 400);
  }

  let count = null;
  if (parts.COUNT !== undefined) {
    count = Number(parts.COUNT);
    if (!Number.isInteger(count) || count < 1 || count > 1000) {
      throw codedError('SCHEDULE_COUNT_INVALID', 'COUNT 必须是 1–1000 的整数', 400);
    }
  }

  let until = null;
  if (parts.UNTIL) {
    const parsed = parseDateTimeValue(parts.UNTIL);
    until = wallToUtc(parsed.utc ? 'UTC' : timezone, parsed);
  }

  const byHour = parts.BYHOUR === undefined ? [] : parseIntList(parts.BYHOUR, 'BYHOUR', { min: 0, max: 23 });
  const byMinute = parts.BYMINUTE === undefined
    ? []
    : parseIntList(parts.BYMINUTE, 'BYMINUTE', { min: 0, max: 59 });
  const bySecond = parts.BYSECOND === undefined
    ? []
    : parseIntList(parts.BYSECOND, 'BYSECOND', { min: 0, max: 59 });
  const byMonthDay = parts.BYMONTHDAY === undefined
    ? []
    : parseIntList(parts.BYMONTHDAY, 'BYMONTHDAY', { min: -31, max: 31 }).filter((one) => one !== 0);
  const byDay = parts.BYDAY === undefined ? [] : parseByDay(parts.BYDAY);

  if (byHour.length > 24) throw codedError('SCHEDULE_PART_INVALID', 'BYHOUR 最多 24 个取值', 400);
  if (byMinute.length > 60) throw codedError('SCHEDULE_PART_INVALID', 'BYMINUTE 最多 60 个取值', 400);

  return {
    text: raw,
    timezone,
    freq,
    interval,
    count,
    until,
    byHour,
    byMinute,
    bySecond,
    byMonthDay,
    byDay,
    startWall: { y: start.y, m: start.m, d: start.d, H: start.H, M: start.M, S: start.S },
    startUtc: wallToUtc(timezone, { y: start.y, m: start.m, d: start.d, H: start.H, M: start.M, S: start.S }),
  };
}

/** 每次触发的小时/分钟/秒候选（缺省取 DTSTART 的时/分/秒）。 */
function clockSlots(rule) {
  const hours = rule.byHour.length ? rule.byHour : [rule.startWall.H];
  const minutes = rule.byMinute.length ? rule.byMinute : [rule.startWall.M];
  const seconds = rule.bySecond.length ? rule.bySecond : [rule.startWall.S];
  return { hours, minutes, seconds };
}

/** 把墙上日期补成完整墙钟时间。 */
function withClock(wall, clock) {
  const out = [];
  for (const hour of clock.hours) {
    for (const minute of clock.minutes) {
      for (const second of clock.seconds) {
        out.push({ y: wall.y, m: wall.m, d: wall.d, H: hour, M: minute, S: second });
      }
    }
  }
  return out;
}

/** 某月的天数。 */
function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/** 某墙上日期的星期（0=周日）。 */
function weekdayOf(wall) {
  return new Date(Date.UTC(wall.y, wall.m, wall.d)).getUTCDay();
}

/** 从基准墙上日期加若干天。 */
function addDays(wall, days) {
  const shifted = new Date(Date.UTC(wall.y, wall.m, wall.d + days));
  return { y: shifted.getUTCFullYear(), m: shifted.getUTCMonth(), d: shifted.getUTCDate() };
}

/** 从基准墙上日期加若干月。 */
function addMonths(wall, months) {
  const total = wall.y * 12 + wall.m + months;
  const year = Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12;
  return { y: year, m: month, d: wall.d };
}

/** 墙上日期比较（只比到日）。 */
function compareDay(a, b) {
  return Date.UTC(a.y, a.m, a.d) - Date.UTC(b.y, b.m, b.d);
}

/**
 * 生成第 index 个周期内的墙上日期（不含时钟）。
 * 只产出「符合 BYDAY / BYMONTHDAY 过滤」的日期。
 */
function wallsForPeriod(rule, index) {
  const start = rule.startWall;
  const out = [];

  if (rule.freq === 'DAILY') {
    const day = addDays(start, index * rule.interval);
    const weekdayOk = rule.byDay.length === 0
      || rule.byDay.some((one) => one.day === weekdayOf(day));
    const monthDayOk = rule.byMonthDay.length === 0
      || rule.byMonthDay.some((one) => one === day.d || one === day.d - daysInMonth(day.y, day.m) - 1);
    if (weekdayOk && monthDayOk) out.push(day);
    return out;
  }

  if (rule.freq === 'WEEKLY') {
    // 以 DTSTART 所在周的周日为周起点，保证同一周内的日期连续
    const weekStart = addDays(start, -weekdayOf(start) + index * rule.interval * 7);
    const days = rule.byDay.length ? rule.byDay.map((one) => one.day) : [weekdayOf(start)];
    for (const dayIndex of [...new Set(days)].sort((a, b) => a - b)) {
      const day = addDays(weekStart, dayIndex);
      if (compareDay(day, start) >= 0) out.push(day);
    }
    return out;
  }

  // MONTHLY
  const month = addMonths({ y: start.y, m: start.m, d: 1 }, index * rule.interval);
  const total = daysInMonth(month.y, month.m);
  if (rule.byDay.length) {
    for (const item of rule.byDay) {
      if (item.ordinal === null) {
        // 无序号：该月所有符合的星期几
        for (let day = 1; day <= total; day += 1) {
          const wall = { y: month.y, m: month.m, d: day };
          if (weekdayOf(wall) === item.day) out.push(wall);
        }
        continue;
      }
      const ordinal = item.ordinal > 0 ? item.ordinal : total + item.ordinal + 1;
      if (ordinal < 1 || ordinal > total) continue;
      const wall = { y: month.y, m: month.m, d: ordinal };
      if (weekdayOf(wall) !== item.day) continue;
      out.push(wall);
    }
  } else {
    const days = rule.byMonthDay.length ? rule.byMonthDay : [start.d];
    for (const item of days) {
      const day = item > 0 ? item : total + item + 1;
      if (day < 1 || day > total) continue;
      out.push({ y: month.y, m: month.m, d: day });
    }
  }
  return out;
}

/** 一个周期的墙上起点（用于跳到 after 附近，避免从很远的过去逐周期数）。 */
function periodStartWall(rule, index) {
  const start = rule.startWall;
  if (rule.freq === 'DAILY') return addDays(start, index * rule.interval);
  if (rule.freq === 'WEEKLY') return addDays(start, -weekdayOf(start) + index * rule.interval * 7);
  return addMonths({ y: start.y, m: start.m, d: 1 }, index * rule.interval);
}

/** 从 after 反推一个大致的周期下标，少走几年空转。 */
function periodHint(rule, afterWall) {
  const span = Date.UTC(afterWall.y, afterWall.m, afterWall.d) - Date.UTC(
    rule.startWall.y,
    rule.startWall.m,
    rule.startWall.d,
  );
  if (rule.freq === 'DAILY') return Math.floor(span / (86400000 * rule.interval));
  if (rule.freq === 'WEEKLY') return Math.floor(span / (7 * 86400000 * rule.interval));
  const months = (afterWall.y - rule.startWall.y) * 12 + (afterWall.m - rule.startWall.m);
  return Math.floor(months / rule.interval);
}

const MAX_PERIODS = 5000;

/**
 * 列出 after 之后的若干次触发时刻。
 * @param {object} rule parseSchedule 的结果
 * @param {{ count?: number, after?: Date }} [options]
 * @returns {Date[]}
 */
export function upcomingRuns(rule, options = {}) {
  const want = Math.min(Math.max(Number(options.count ?? 5), 1), 50);
  const after = options.after instanceof Date ? options.after : new Date();
  const afterWall = utcToWall(rule.timezone, after);
  const clock = clockSlots(rule);
  const out = [];
  let seen = 0;
  // 有 COUNT 时必须从第 0 期数起，才能知道第几次；没有 COUNT 可以直接跳到附近。
  let index = rule.count === null ? Math.max(periodHint(rule, afterWall) - 1, 0) : 0;

  for (; index < MAX_PERIODS; index += 1) {
    const walls = wallsForPeriod(rule, index);
    if (!walls.length && index > 0 && periodStartWall(rule, index) > afterWall) break;
    const candidates = walls.flatMap((wall) => withClock(wall, clock))
      .map((wall) => ({ wall, instant: wallToUtc(rule.timezone, wall) }))
      .sort((a, b) => a.instant - b.instant);

    for (const candidate of candidates) {
      // DTSTART 本身就是第一次；早于它的候选（如 BYDAY 排在前面的同周日期）不算
      if (candidate.instant < rule.startUtc) continue;
      if (rule.until && candidate.instant > rule.until) return out;
      seen += 1;
      if (rule.count !== null && seen > rule.count) return out;
      if (candidate.instant > after) out.push(candidate.instant);
      if (out.length >= want) return out;
    }

    const periodEnd = periodStartWall(rule, index + 1);
    if (periodEnd > afterWall && out.length >= want) break;
    // 已经越过 after 很久还没有结果，说明规则本身不会再触发（例如 2 月 30 日）
    if (compareDay(periodStartWall(rule, index), addDays(afterWall, 366 * 5)) > 0) break;
  }
  return out;
}

/** 下一次触发时刻；不会再触发返回 null。 */
export function nextRun(rule, after = new Date()) {
  return upcomingRuns(rule, { count: 1, after })[0] ?? null;
}

/** 给人看的规则摘要（列表与详情用）。 */
export function describeSchedule(rule) {
  const clock = clockSlots(rule);
  const timeText = clock.hours.length === 1 && clock.minutes.length === 1
    ? `${String(clock.hours[0]).padStart(2, '0')}:${String(clock.minutes[0]).padStart(2, '0')}`
    : `${clock.hours.length} 个时点`;
  const every = rule.interval > 1 ? `每 ${rule.interval} ` : '每';

  if (rule.freq === 'DAILY') {
    return `${every}天 ${timeText}`;
  }
  if (rule.freq === 'WEEKLY') {
    const days = rule.byDay.length
      ? rule.byDay.map((one) => WEEKDAY_TEXT[one.day]).join('、')
      : WEEKDAY_TEXT[weekdayOf(rule.startWall)];
    return `${every}周（${days}）${timeText}`;
  }
  if (rule.byDay.length) {
    const days = rule.byDay
      .map((one) => `${one.ordinal === null ? '' : `${one.ordinal} `}${WEEKDAY_TEXT[one.day]}`)
      .join('、');
    return `${every}月（${days}）${timeText}`;
  }
  const days = rule.byMonthDay.length ? rule.byMonthDay.join('、') : String(rule.startWall.d);
  return `${every}月 ${days} 日 ${timeText}`;
}
