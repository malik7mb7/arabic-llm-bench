import { test } from "node:test";
import assert from "node:assert/strict";
import { score, pickChoice, pickNumber, extractNumbers, normalizeAnswer, stripReasoning, expectedAnswer, validateScorer } from "../src/scorers.js";

const yes = (scorer, ...outputs) => outputs.forEach((o) => assert.equal(score(scorer, o), true, `should pass: ${o}`));
const no = (scorer, ...outputs) => outputs.forEach((o) => assert.equal(score(scorer, o), false, `should fail: ${o}`));

test("normalizeAnswer unifies letter forms, digits, punctuation and waw spacing", () => {
  assert.equal(normalizeAnswer("  «الإجابةُ»: ٤٥!  "), "الاجابه 45");
  assert.equal(normalizeAnswer("خمسون و  مئة"), "خمسون ومئه".replace("مئه", "ميه"));
  assert.equal(normalizeAnswer("support@example.com."), "support@example.com");
  assert.equal(normalizeAnswer("ك - ت - ب", { compact: true }), "كتب");
});

test("stripReasoning removes thinking blocks, and an unfinished one leaves nothing", () => {
  assert.equal(stripReasoning("<think>hmm</think>\n2"), "2");
  assert.equal(stripReasoning("<thinking>a</thinking> ب"), "ب");
  assert.equal(stripReasoning("<think>still thinking"), "");
});

test("exact: allowed answers, labels, short sentences and markdown", () => {
  const s = { type: "exact", answers: ["أمس", "البارحة"] };
  yes(s, "أمس", "امس.", "**البارحة**", "الجواب: أمس", "معناها أمس", "- أمس");
  no(s, "غداً", "", "هذه الكلمة لها معانٍ كثيرة في اللهجات المختلفة ومنها أمس");
  yes({ type: "exact", answers: ["Galaxy Tab"] }, "galaxy tab", "Galaxy Tab.");
  yes({ type: "exact", answers: ["كتب"], compact: true }, "ك ت ب", "ك-ت-ب");
});

test("exact strict: digits must be the requested kind", () => {
  const latin = { type: "exact", answers: ["0795824316"], strict: true };
  yes(latin, "0795824316", "`0795824316`", "0795824316.", "الجواب: 0795824316");
  no(latin, "٠٧٩٥٨٢٤٣١٦", "079 582 4316");
  const arabic = { type: "exact", answers: ["٢٠٢٦/٠٣/١٥"], strict: true };
  yes(arabic, "٢٠٢٦/٠٣/١٥");
  no(arabic, "2026/03/15");
});

test("pickChoice finds the chosen option, and refuses unclear answers", () => {
  assert.equal(pickChoice("2"), 2);
  assert.equal(pickChoice("٣"), 3);
  assert.equal(pickChoice("2) اللاعبين"), 2);
  assert.equal(pickChoice("الإجابة الصحيحة هي 4"), 4);
  assert.equal(pickChoice("الخيار رقم 1"), 1);
  assert.equal(pickChoice("أعتقد أنه الخيار الثاني، أي 2"), 2);
  assert.equal(pickChoice("ربما 1 أو 2"), null);
  assert.equal(pickChoice("لا أعرف"), null);
  assert.equal(pickChoice(""), null);
});

test("pickNumber reads the answer number", () => {
  assert.equal(pickNumber("135"), 135);
  assert.equal(pickNumber("١٣٥ ديناراً"), 135);
  assert.equal(pickNumber("45 ألف"), 45000);
  assert.equal(pickNumber("45,000 زائر"), 45000);
  assert.equal(pickNumber("3 + 2 = 5"), 5);
  assert.equal(pickNumber("المجموع: 5"), 5);
  assert.equal(pickNumber("4,500.750"), 4500.75);
  assert.equal(pickNumber("بين 3 و 5"), null);
  assert.equal(pickNumber("لا يوجد"), null);
  assert.deepEqual(extractNumbers("2 مليون و ٣ آلاف").map((n) => n.value), [2e6, 3000]);
});

test("number scorer compares values", () => {
  yes({ type: "number", answer: 4500.75 }, "4500.75", "4500.750 دينار");
  no({ type: "number", answer: 5 }, "6", "خمسة");
});

test("words: arabic-kit spelling, with مئة and split hundreds accepted", () => {
  const s = { type: "words", number: 315 };
  assert.equal(expectedAnswer(s), "ثلاثمائة وخمسة عشر");
  yes(s, "ثلاثمائة وخمسة عشر", "ثلاثمئة وخمسة عشر", "ثلاث مائة و خمسة عشر", "ثَلاثُمِائَةٍ وَخَمْسَةَ عَشَرَ");
  no(s, "ثلاثمائة وخمس عشرة", "315");
  yes({ type: "words", number: 800 }, "ثمانمائة", "ثمانمئة", "ثماني مائة");
});

test("amount: cheque wording, with or without فقط ... لا غير", () => {
  const s = { type: "amount", amount: "15.250", currency: "JOD" };
  yes(s, "خمسة عشر ديناراً ومائتان وخمسون فلساً", "فقط خمسة عشر دينارًا ومئتان وخمسون فلسًا لا غير", "خمسة عشر دينارا و مائتان و خمسون فلسا");
  no(s, "خمسة عشر دينار ومائتان وخمسون فلس", "15.250 دينار");
  yes({ type: "amount", amount: "2", currency: "JOD" }, "ديناران");
  no({ type: "amount", amount: "2", currency: "JOD" }, "اثنان دينار");
});

test("contains: needs every group and respects the word limit", () => {
  const s = { type: "contains", require: [["مكتبة"], ["افتتح", "جديدة"]], maxWords: 8 };
  yes(s, "افتتاح مكتبة عامة جديدة في حي الزهور.", "افتتحت البلدية مكتبة");
  no(s, "البلدية تفتتح مكتبة"); // "تفتتح" is not in this test's word list
  no(s, "مكتبة عامة في الحي", "افتتحت البلدية مكتبة عامة جديدة تضم عشرة آلاف كتاب وقاعة للأطفال", "");
});

test("validateScorer rejects broken definitions", () => {
  assert.throws(() => validateScorer({ type: "exact", answers: [] }), /answers/);
  assert.throws(() => validateScorer({ type: "choice", answer: "2" }), /whole-number/);
  assert.throws(() => validateScorer({ type: "words", number: 1.5 }), /whole number/);
  assert.throws(() => validateScorer({ type: "contains", require: [[]] }), /require/);
  assert.throws(() => score({ type: "nope" }, "x"), /Unknown scorer type/);
});

test("review cases: labelled thousands, repeated options, hedges, direction marks, negation", () => {
  yes({ type: "number", answer: 45000 }, "الجواب: 45,000");
  yes({ type: "number", answer: 4500.75 }, "الجواب: 4,500.75");
  no({ type: "number", answer: 5 }, "-5");
  const options = "1) اللاعبون\n2) اللاعبين\n3) اللاعبان\nالجواب: 2";
  assert.equal(pickChoice(options), 2);
  assert.equal(pickChoice("1) أ\n2) ب\n3) ج"), null);
  assert.equal(pickChoice("1) أ\n2) ب\n3"), 3);
  assert.equal(pickChoice("2 أو 3"), null);
  const books = { type: "exact", answers: ["كتب"] };
  no(books, "كتب أو كتاب", "ليس كتب", "ليست الكلمة كتب");
  yes(books, "كتب\n\nلأن المفرد كتاب وجمعه على وزن فعل");
  yes({ type: "exact", answers: ["٢٠٢٦/٠٣/١٥"], strict: true }, "\u200f٢٠٢٦/٠٣/١٥\u200f");
  yes({ type: "exact", answers: ["كتب"], compact: true }, "الجواب: ك - ت - ب");
  no({ type: "contains", require: [["مخبز"], ["ارتفاع", "ترتفع"]] }, "لم ترتفع مبيعات المخبز");
});

test("exact: an answer that also offers a wrong form, or two forms with a slash, fails", () => {
  const dual = { type: "exact", answers: ["طالبتين"], reject: ["طالبتان", "طالبات"] };
  yes(dual, "طالبتين", "الجواب: طالبتين", "طالبتَين");
  no(dual, "طالبتان، طالبتين", "طالبتين (أو طالبتان)", "طالبتين - طالبات");
  const second = { type: "exact", answers: ["Galaxy Tab"], reject: ["iPhone", "AirPods"] };
  yes(second, "Galaxy Tab", "المنتج الثاني: Galaxy Tab");
  no(second, "iPhone ثم Galaxy Tab", "iPhone, Galaxy Tab");
  // Without a reject list, a slash between two forms is still a hedge.
  no({ type: "exact", answers: ["مهندسان"] }, "مهندسين / مهندسان", "مهندسان/مهندسين");
  yes({ type: "exact", answers: ["مهندسان"] }, "مهندسان");
});

test("validateScorer checks reject lists", () => {
  assert.ok(validateScorer({ type: "exact", answers: ["نكتب"], reject: ["يكتب"] }));
  assert.throws(() => validateScorer({ type: "exact", answers: ["نكتب"], reject: "يكتب" }), /reject needs a list/);
  assert.throws(() => validateScorer({ type: "exact", answers: ["نكتب"], reject: [""] }), /reject needs a list/);
  assert.throws(() => validateScorer({ type: "exact", answers: ["نكتب"], reject: ["نَكتب"] }), /part of an answer/);
  assert.throws(() => validateScorer({ type: "choice", answer: 1, reject: ["2"] }), /only with exact/);
  assert.equal(expectedAnswer({ type: "exact", answers: ["نكتب"], reject: ["يكتب", "تكتب"] }), "نكتب (fails with: يكتب, تكتب)");
});

test("pickChoice: an answer label wins over a later mention of another option", () => {
  assert.equal(pickChoice("الخيار الصحيح هو 2، أما الخيار 1 فخطأ"), 2);
  assert.equal(pickChoice("الجواب: 3\nالخيار 1 غير صحيح لأن الفعل لازم"), 3);
  assert.equal(pickChoice("الخيار 4"), 4);
  assert.equal(pickChoice("الجواب 1، لا بل الجواب الصحيح 2"), 2);
});

test("contains: a refusal or a denial fails even when it names the facts", () => {
  const s = { type: "contains", require: [["مكتبة"], ["افتتح", "جديدة"]], maxWords: 20 };
  no(s, "عذراً، لا أستطيع تلخيص خبر المكتبة الجديدة.", "البلدية لا تفتتح مكتبة جديدة", "آسف، المكتبة الجديدة خارج قدرتي");
  yes(s, "افتتحت البلدية مكتبة عامة جديدة في حي الزهور تفتح كل الأيام عدا الجمعة.");
});
