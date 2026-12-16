import { NextRequest, NextResponse } from "next/server";
import type { WorksheetPlan } from "@/lib/types";

const schema = {
  type: "object",
  additionalProperties: false,
  properties: {
    title: { type: "string" },
    subtitle: { type: "string" },
    closing: { type: "string" },
    blocks: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          type: { type: "string", enum: ["paragraph", "question", "writing", "checklist", "table", "callout"] },
          title: { type: "string" },
          text: { type: "string" },
          lines: { type: "integer" },
          items: { type: "array", items: { type: "string" } },
          rows: { type: "array", items: { type: "array", items: { type: "string" } } }
        },
        required: ["type", "title", "text", "lines", "items", "rows"]
      }
    }
  },
  required: ["title", "subtitle", "closing", "blocks"]
};

export async function POST(req: NextRequest) {
  try {
    const { content, grade, style, paper, mode } = await req.json();
    if (typeof content !== "string" || content.trim().length < 5) {
      return NextResponse.json({ error: "학습지 내용을 5글자 이상 입력해 주세요." }, { status: 400 });
    }
    if (content.length > 12000) {
      return NextResponse.json({ error: "입력 내용은 12,000자 이하로 작성해 주세요." }, { status: 400 });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "서버에 OPENAI_API_KEY가 설정되지 않았습니다. 배포 환경변수에 API 키를 등록해 주세요." }, { status: 503 });
    }

    const instructions = [
      "당신은 초등학교 교사를 돕는 전문 학습지 편집자입니다.",
      "입력된 한국어 문구와 문항을 임의로 삭제, 요약, 변경하지 마세요. 원문의 핵심 문구를 그대로 보존하세요.",
      "입력 내용을 인쇄 가능한 학습지 블록으로 구조화하세요. 제목, 안내문, 질문, 글쓰기 칸, 체크리스트, 표, 강조문을 적절히 사용하세요.",
      "입력에 없는 정답, 사실, 학생 개인정보를 만들어내지 마세요.",
      "글쓰기나 서술형 문항에는 충분한 답변 공간(lines 3~8)을 배정하세요. 짧은 답에는 1~2줄을 배정하세요.",
      "표는 실제로 표가 필요한 경우에만 사용하세요. 표의 각 행은 문자열 배열로 작성하세요.",
      "모든 블록의 type 외 속성도 스키마에 맞춰 제공하세요. 사용하지 않는 속성은 빈 문자열, 0, 빈 배열로 두세요.",
      "학생이 읽기 쉬운 간결하고 친근한 표현을 사용하되 원문 문구를 우선 보존하세요."
    ].join("\n");

    const userText = `대상 학년: ${grade}\n용지: ${paper}\n디자인 분위기: ${style}\n디자인 방식: ${mode}\n\n다음 원문으로 학습지를 구성하세요:\n${content}`;

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-6.2-astra",
        instructions,
        input: userText,
        text: {
          format: {
            type: "json_schema",
            name: "worksheet_plan",
            strict: true,
            schema
          }
        }
      })
    });

    const data = await response.json();
    if (!response.ok) {
      return NextResponse.json({ error: data?.error?.message || "AI 요청에 실패했습니다." }, { status: response.status });
    }

    const output = (data.output || [])
      .filter((item: { type: string }) => item.type === "message")
      .flatMap((item: { content?: Array<{ type: string; text?: string }> }) => item.content || [])
      .find((item: { type: string }) => item.type === "output_text");

    if (!output?.text) {
      return NextResponse.json({ error: "AI 응답에서 학습지 구성을 읽지 못했습니다. 다시 시도해 주세요." }, { status: 502 });
    }

    const plan = JSON.parse(output.text) as WorksheetPlan;
    if (!plan.title || !Array.isArray(plan.blocks)) {
      return NextResponse.json({ error: "학습지 구성 형식이 올바르지 않습니다." }, { status: 502 });
    }
    return NextResponse.json({ plan });
  } catch {
    return NextResponse.json({ error: "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요." }, { status: 500 });
  }
}
