export const RETRO_TEXT = {
  closedPlan: "종료된 주간 계획을 확인하세요.",
  invalidChanges: "회고에서 바꿀 기록을 확인하세요.",
  invalidEntry: "수정할 보스 등록을 확인하세요.",
  duplicateEntry: "같은 보스의 시간은 한 번만 선택하세요.",
  ineligibleEntry: "이번 회고에서 시간을 바꿀 수 있는 보스를 확인하세요.",
  undone: "미완료",
  late: "지연",
  early: "빠름",
  onTime: "정시",
} as const;

// Everything the retro overlay says, in one place to tune.
export const RETRO_OVERLAY_TEXT = {
  button: "회고",
  buttonUndecided: "회고, 처리 전",
  dialog: "지난 주간 회고",
  prevWeek: "이전 주",
  nextWeek: "다음 주",
  close: "닫기",
  decide: "등록 시간, 바꿀까요?",
  previous: "전주",
  skip: "넘기기",
  apply: "적용",
  applying: "적용 중",
  minutes: "분",
  done: "완료",
  blocked: "막힘",
  none: "—",
  empty: "없음",
  loadFailed: "불러오지 못했습니다.",
  chips: { all: "계획", done: "완료", late: "지연", blocked: "막힘", time: "예상→실제" },
} as const;
