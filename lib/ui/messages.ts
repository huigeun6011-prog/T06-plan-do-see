const HINTS: Record<string, string> = {
  title: "이름은 1~100자로 입력하세요",
  clear_minutes: "시간은 1~10000분 사이의 정수로 입력하세요",
  party_size: "파티 인원은 1~99명 사이의 정수로 입력하세요",
  reward_meso: "보상은 0~9,007,199,254,740,991 메소 사이로 입력하세요",
  doping: "도핑은 1~100자로 입력하세요",
  memo: "메모는 500자까지입니다",
  target_count: "목표 횟수는 1~1000 사이의 정수로 입력하세요",
  tags: "태그를 확인하세요",
  name: "캐릭터 이름은 1~30자로 입력하세요",
  line: "줄 번호를 확인하세요",
  text: "붙여넣은 내용을 확인하세요",
  character_id: "캐릭터를 확인하세요",
  character: "캐릭터를 확인하세요",
  root_id: "항목을 확인하세요",
  entry: "등록 항목을 확인하세요",
  entry_id: "수정할 보스 등록을 확인하세요",
  id: "캐릭터를 확인하세요",
  period_kind: "주기에서 주간 또는 월간을 선택하세요",
  todo_id: "할 일을 확인하세요",
  run_date: "기록 날짜를 올바른 YYYY-MM-DD 형식으로 입력하세요",
  started_at: "시작 시각을 확인하세요",
  ended_at: "종료 시각을 확인하세요",
  miss_reason: "사유는 200자까지 입력할 수 있습니다",
  plan_id: "오늘 계획을 확인하세요",
  units: "완료 횟수는 0~1000 사이의 정수로 입력하세요",
  actual_minutes: "소요 시간은 0~10000분 사이의 정수로 입력하세요",
  picks: "고른 항목을 확인하세요",
  budget_minutes: "분은 1~1440 사이 숫자입니다",
  pick_source: "계획 방식을 확인하세요",
  position: "고른 순서를 확인하세요",
  planned_units: "횟수를 확인하세요",
  block_no: "블록을 확인하세요",
  block_level: "블록을 확인하세요",
  boss_limit: "보스는 캐릭터당 최대 개수를 넘을 수 없습니다",
};

const GENERIC = "입력을 확인하세요";

// Server messages are mostly English: show a short Korean hint, keep the server text when it is already Korean.
export function koMessage(field: string | undefined, message: string, fallback = GENERIC): string {
  if (/\p{Script=Hangul}/u.test(message)) return message;
  if (field === "title" && /already exists|earlier line/i.test(message)) return "이미 있는 제목입니다";
  if (field === "name" && message === "This name already exists.") return "이미 있는 캐릭터 이름입니다";
  if (field === "tags") {
    if (message === "Use up to 10 tags.") return "태그는 10개까지입니다";
    if (message === "Use each tag once.") return "같은 태그는 한 번만 입력하세요";
    if (message === "Use 1–30 characters.") return "태그는 1~30자로 입력하세요";
  }
  if (field === "units" && message === "Use one unit for this todo.") return "이 할 일의 완료 횟수는 1이어야 합니다";
  if (field === "id" || field === "root_id") {
    const label = field === "id" ? "캐릭터" : "등록 항목";
    if (message === "Include each ID once.") return `${label} 순서 목록에 중복이 있습니다`;
    if (message === "Send an ordered list of IDs.") return `${label} 순서 목록을 확인하세요`;
  }
  return (field !== undefined && Object.hasOwn(HINTS, field) ? HINTS[field] : undefined) ?? fallback;
}
