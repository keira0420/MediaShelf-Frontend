function splitAssEventFields(raw: string, fieldCount: number): string[] | null {
    if (fieldCount <= 1) {
        return [raw];
    }
    const fields: string[] = [];
    let cursor = 0;
    for (let index = 0; index < fieldCount - 1; index += 1) {
        const commaIndex = raw.indexOf(",", cursor);
        if (commaIndex < 0) {
            return null;
        }
        fields.push(raw.slice(cursor, commaIndex));
        cursor = commaIndex + 1;
    }
    fields.push(raw.slice(cursor));
    return fields;
}

function parseAssTimeToCentiseconds(raw: string): number | null {
    const matcher = String(raw || "").trim().match(/^(\d+):([0-5]?\d):([0-5]?\d)(?:[.](\d+))?$/);
    if (!matcher) {
        return null;
    }
    const hours = Number(matcher[1]);
    const minutes = Number(matcher[2]);
    const seconds = Number(matcher[3]);
    const fraction = String(matcher[4] || "").padEnd(2, "0").slice(0, 2);
    const centiseconds = fraction ? Number(fraction) : 0;
    if (![hours, minutes, seconds, centiseconds].every(Number.isFinite)) {
        return null;
    }
    return (((hours * 60 + minutes) * 60) + seconds) * 100 + centiseconds;
}

function formatAssTimeFromCentiseconds(value: number): string {
    const totalCentiseconds = Math.max(0, Math.round(value));
    const hours = Math.floor(totalCentiseconds / 360000);
    const minutes = Math.floor((totalCentiseconds % 360000) / 6000);
    const seconds = Math.floor((totalCentiseconds % 6000) / 100);
    const centiseconds = totalCentiseconds % 100;
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(centiseconds).padStart(2, "0")}`;
}

export function shiftAssSubtitleTimeline(content: string, offsetSec: number): string {
    const safeOffsetCentiseconds = Math.max(0, Math.floor(Number(offsetSec) || 0)) * 100;
    if (!content || safeOffsetCentiseconds <= 0) {
        return content;
    }

    const useCrlf = content.includes("\r\n");
    const lines = content.replace(/\r/g, "").split("\n");
    const eventsHeaderIndex = lines.findIndex(line => /^\s*\[Events\]\s*$/i.test(line));
    if (eventsHeaderIndex < 0) {
        return content;
    }

    let formatIndex = -1;
    let sectionEnd = lines.length;
    for (let index = eventsHeaderIndex + 1; index < lines.length; index += 1) {
        const line = lines[index];
        if (formatIndex < 0 && /^\s*Format\s*:/i.test(line)) {
            formatIndex = index;
            continue;
        }
        if (/^\s*\[[^\]]+\]\s*$/i.test(line)) {
            sectionEnd = index;
            break;
        }
    }
    if (formatIndex < 0) {
        return content;
    }

    const formatLine = lines[formatIndex].replace(/^\s*Format\s*:\s*/i, "");
    const formatFields = formatLine.split(",").map(item => item.trim());
    const startFieldIndex = formatFields.findIndex(item => /^start$/i.test(item));
    const endFieldIndex = formatFields.findIndex(item => /^end$/i.test(item));
    if (startFieldIndex < 0 || endFieldIndex < 0) {
        return content;
    }

    const removeLineIndexes = new Set<number>();
    for (let index = formatIndex + 1; index < sectionEnd; index += 1) {
        const line = lines[index];
        if (!/^\s*Dialogue\s*:/i.test(line)) {
            continue;
        }
        const prefix = line.match(/^\s*Dialogue\s*:\s*/i)?.[0] || "Dialogue: ";
        const payload = line.slice(prefix.length);
        const fields = splitAssEventFields(payload, formatFields.length);
        if (!fields || fields.length <= Math.max(startFieldIndex, endFieldIndex)) {
            continue;
        }
        const startCentiseconds = parseAssTimeToCentiseconds(fields[startFieldIndex]);
        const endCentiseconds = parseAssTimeToCentiseconds(fields[endFieldIndex]);
        if (startCentiseconds === null || endCentiseconds === null) {
            continue;
        }
        const shiftedEnd = endCentiseconds - safeOffsetCentiseconds;
        if (shiftedEnd <= 0) {
            removeLineIndexes.add(index);
            continue;
        }
        fields[startFieldIndex] = formatAssTimeFromCentiseconds(startCentiseconds - safeOffsetCentiseconds);
        fields[endFieldIndex] = formatAssTimeFromCentiseconds(shiftedEnd);
        lines[index] = `${prefix}${fields.join(",")}`;
    }

    const shifted = lines.filter((_, index) => !removeLineIndexes.has(index)).join("\n");
    return useCrlf ? shifted.replace(/\n/g, "\r\n") : shifted;
}
