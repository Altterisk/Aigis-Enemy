import { FEEDBACK_LIMITS, type FeedbackLabels } from "@altterisk/game-hub";
import type { Lang } from "./i18n";

/** The feedback dialog in the page's language: English keeps the hub's wording except for the hint. */
const EN: Partial<FeedbackLabels> = {
  messageHint: "A wrong number or effect text, a missing unit, enemy or stage, a translation problem, or an idea. No account needed.",
};

const JA: Partial<FeedbackLabels> = {
  title: "フィードバック",
  close: "閉じる",
  kind: "種類",
  bug: "不具合",
  data: "データの誤り",
  idea: "提案",
  other: "その他",
  message: "内容",
  messageHint: "数値や効果文の誤り、載っていないユニット・敵・ステージ、翻訳の問題、ご提案など。アカウントは不要です。",
  email: "メールアドレス（任意）",
  emailHint: "返信が必要な場合のみ。",
  send: "送信",
  sending: "送信中…",
  sent: "届きました。ありがとうございます。",
  sentHint: "すべて手作業で読んでいるため、返信には数日かかることがあります。",
  short: "もう少し詳しく書いてください。",
  long: `${FEEDBACK_LIMITS.message}文字以内でお願いします。`,
  badEmail: "メールアドレスの形式が正しくないようです。",
  cooldown: (s) => `送信したばかりです。あと${s}秒で再送信できます。`,
  rate: (s) => (s ? `現在送信が混み合っています。約${Math.ceil(s / 60)}分後にお試しください。` : "現在送信が混み合っています。しばらくしてからお試しください。"),
  network: "送信できませんでした。接続を確認して、もう一度お試しください。",
  server: "送信できませんでした。しばらくしてからお試しください。",
  privacy: "一緒に送られるもの：表示中のページ、サイトのバージョン、ブラウザと国。IPアドレスは保存されません。",
};

export const feedbackLabels = (lang: Lang): Partial<FeedbackLabels> => (lang === "ja" ? JA : EN);
