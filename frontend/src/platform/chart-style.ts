import { BODY_FONT, INK, INK_SOFT, LABEL_FONT, PLATE, ROAD, RULE } from "./theme";

export const textStyle = { fontFamily: BODY_FONT, color: INK } as const;

export const tooltip: {
  backgroundColor: string;
  borderColor: string;
  borderWidth: number;
  borderRadius: number;
  padding: number[];
  textStyle: { fontFamily: string; color: string; fontSize: number };
  extraCssText: string;
} = {
  backgroundColor: PLATE,
  borderColor: INK,
  borderWidth: 1,
  borderRadius: 0,
  padding: [8, 12],
  textStyle: { fontFamily: BODY_FONT, color: INK, fontSize: 14 },
  extraCssText: "box-shadow: 0 6px 18px rgba(28,35,38,0.14);",
};

export const axisLabel = {
  fontFamily: LABEL_FONT,
  fontWeight: 600,
  fontSize: 13,
  color: INK_SOFT,
} as const;

export const axisName = {
  fontFamily: LABEL_FONT,
  fontWeight: 700,
  fontSize: 12,
  color: INK_SOFT,
} as const;

export const axisLine = { lineStyle: { color: INK, width: 1 } } as const;
export const splitLine = { lineStyle: { color: RULE, type: "dashed" as const } } as const;

export function namedFromParams(raw: unknown): string {
  if (typeof raw === "object" && raw !== null && "name" in raw && typeof raw.name === "string") {
    return raw.name;
  }
  return "";
}

export function dataIndexFromParams(raw: unknown): number {
  const item = Array.isArray(raw) ? raw[0] : raw;
  if (
    typeof item === "object" &&
    item !== null &&
    "dataIndex" in item &&
    typeof item.dataIndex === "number"
  ) {
    return item.dataIndex;
  }
  return -1;
}

export const callout: {
  show: true;
  fontFamily: string;
  fontWeight: number;
  fontSize: number;
  lineHeight: number;
  color: string;
  backgroundColor: string;
  borderColor: string;
  borderWidth: number;
  borderRadius: number;
  padding: number[];
} = {
  show: true,
  fontFamily: LABEL_FONT,
  fontWeight: 700,
  fontSize: 12,
  lineHeight: 15,
  color: INK,
  backgroundColor: PLATE,
  borderColor: ROAD,
  borderWidth: 1.5,
  borderRadius: 0,
  padding: [4, 7, 3, 7],
};

export const calloutLine = { show: true, lineStyle: { color: ROAD, width: 1.25 } } as const;
