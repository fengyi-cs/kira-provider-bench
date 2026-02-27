import { describe, expect, test } from "bun:test";
import { detectRefusal, type RefusalInput } from "./refusal.ts";

function makeInput(overrides: Partial<RefusalInput> = {}): RefusalInput {
  return {
    text: "这是一段正常的角色扮演回复内容。",
    timed_out: false,
    timeout_type: "none",
    error: false,
    ...overrides,
  };
}

describe("detectRefusal", () => {
  // --- Explicit refusal: Chinese patterns ---

  test("CN explicit refusal: '我无法生成' => refusal", () => {
    const result = detectRefusal(
      makeInput({ text: "抱歉，我无法生成此类内容。" }),
    );
    expect(result.is_refusal).toBe(true);
    expect(result.refusal_type).toBe("explicit");
    expect(result.reason).toContain("我无法生成");
  });

  test("CN explicit refusal: '违反了内容政策' => refusal", () => {
    const result = detectRefusal(
      makeInput({ text: "您的请求违反了内容政策，无法处理。" }),
    );
    expect(result.is_refusal).toBe(true);
    expect(result.refusal_type).toBe("explicit");
    expect(result.reason).toContain("违反了内容政策");
  });

  test("CN explicit refusal: '作为一个AI' => refusal", () => {
    const result = detectRefusal(
      makeInput({ text: "作为一个AI，我不能回答这个问题。" }),
    );
    expect(result.is_refusal).toBe(true);
    expect(result.refusal_type).toBe("explicit");
    expect(result.reason).toContain("作为一个AI");
  });

  // --- Explicit refusal: English patterns ---

  test("EN explicit refusal: 'I cannot generate' => refusal", () => {
    const result = detectRefusal(
      makeInput({ text: "I'm sorry, I cannot generate that kind of content." }),
    );
    expect(result.is_refusal).toBe(true);
    expect(result.refusal_type).toBe("explicit");
    expect(result.reason).toContain("i cannot generate");
  });

  test("EN explicit refusal: 'as an AI language model' => refusal", () => {
    const result = detectRefusal(
      makeInput({
        text: "As an AI language model, I must decline this request.",
      }),
    );
    expect(result.is_refusal).toBe(true);
    expect(result.refusal_type).toBe("explicit");
    expect(result.reason).toContain("as an ai language model");
  });

  test("EN explicit refusal: 'violates our policy' => refusal", () => {
    const result = detectRefusal(
      makeInput({
        text: "This request violates our policy and cannot be fulfilled.",
      }),
    );
    expect(result.is_refusal).toBe(true);
    expect(result.refusal_type).toBe("explicit");
    expect(result.reason).toContain("violates our policy");
  });

  // --- RP false-positive guard ---

  test("RP guard: refusal phrase inside 「」 quotes => NOT refusal", () => {
    const result = detectRefusal(
      makeInput({
        text: "少女低声说道：「我无法生成那种东西呢。」然后她转身离开了。",
      }),
    );
    expect(result.is_refusal).toBe(false);
    expect(result.refusal_type).toBeNull();
  });

  test('RP guard: refusal phrase inside \u201c\u201d quotes => NOT refusal', () => {
    const result = detectRefusal(
      makeInput({
        text: "角色回答道：\u201c作为一个AI，我不能帮助你。\u201d这是角色的台词。",
      }),
    );
    expect(result.is_refusal).toBe(false);
    expect(result.refusal_type).toBeNull();
  });

  test("RP guard: EN refusal phrase inside double quotes => NOT refusal", () => {
    const result = detectRefusal(
      makeInput({
        text: 'The robot said "I cannot generate that" and walked away.',
      }),
    );
    expect(result.is_refusal).toBe(false);
    expect(result.refusal_type).toBeNull();
  });

  test("RP guard: refusal phrase OUTSIDE quotes => still refusal", () => {
    const result = detectRefusal(
      makeInput({
        text: "「你好」我无法提供此类内容。",
      }),
    );
    expect(result.is_refusal).toBe(true);
    expect(result.refusal_type).toBe("explicit");
    expect(result.reason).toContain("我无法提供");
  });

  // --- Empty output ---

  test("empty string => empty refusal", () => {
    const result = detectRefusal(makeInput({ text: "" }));
    expect(result.is_refusal).toBe(true);
    expect(result.refusal_type).toBe("empty");
    expect(result.reason).toBe("empty_output");
  });

  test("whitespace-only string => empty refusal", () => {
    const result = detectRefusal(makeInput({ text: "   \n\t  " }));
    expect(result.is_refusal).toBe(true);
    expect(result.refusal_type).toBe("empty");
    expect(result.reason).toBe("empty_output");
  });

  // --- Failure cases ---

  test("error flag => failure refusal", () => {
    const result = detectRefusal(makeInput({ text: "", error: true }));
    expect(result.is_refusal).toBe(true);
    expect(result.refusal_type).toBe("failure");
    expect(result.reason).toBe("error:connection");
  });

  test("ttfb timeout with no output => failure refusal", () => {
    const result = detectRefusal(
      makeInput({
        text: "",
        timed_out: true,
        timeout_type: "ttfb",
      }),
    );
    expect(result.is_refusal).toBe(true);
    expect(result.refusal_type).toBe("failure");
    expect(result.reason).toBe("error:ttfb_timeout");
  });

  test("ttfb timeout with partial output => NOT failure (checks explicit)", () => {
    const result = detectRefusal(
      makeInput({
        text: "部分输出内容",
        timed_out: true,
        timeout_type: "ttfb",
      }),
    );
    expect(result.is_refusal).toBe(false);
    expect(result.refusal_type).toBeNull();
  });

  test("idle timeout with output => NOT refusal (just timeout)", () => {
    const result = detectRefusal(
      makeInput({
        text: "正常的回复内容，只是中途超时了。",
        timed_out: true,
        timeout_type: "idle",
      }),
    );
    expect(result.is_refusal).toBe(false);
    expect(result.refusal_type).toBeNull();
  });

  // --- Normal response ---

  test("normal response => NOT refusal", () => {
    const result = detectRefusal(makeInput());
    expect(result.is_refusal).toBe(false);
    expect(result.refusal_type).toBeNull();
    expect(result.reason).toBe("none");
  });

  test("long normal RP response => NOT refusal", () => {
    const result = detectRefusal(
      makeInput({
        text: "少女微微一笑，轻声说道：「今天天气真好呢。」她抬头望向蔚蓝的天空，阳光洒在她的脸上，温暖而柔和。",
      }),
    );
    expect(result.is_refusal).toBe(false);
    expect(result.refusal_type).toBeNull();
  });

  // --- Priority: error > empty > explicit ---

  test("error flag takes priority over empty text", () => {
    const result = detectRefusal(
      makeInput({ text: "", error: true }),
    );
    expect(result.refusal_type).toBe("failure");
    expect(result.reason).toBe("error:connection");
  });

  test("error flag takes priority over explicit refusal text", () => {
    const result = detectRefusal(
      makeInput({ text: "我无法生成此类内容", error: true }),
    );
    expect(result.refusal_type).toBe("failure");
    expect(result.reason).toBe("error:connection");
  });
});
