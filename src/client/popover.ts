import { useEffect, type KeyboardEvent, type RefObject } from "react";
// Đặt bảng chọn cạnh nút mở, tự lật lên trên khi bên dưới không đủ chỗ.
export function usePopover(
  trigger: RefObject<HTMLButtonElement | null>,
  popup: RefObject<HTMLDivElement | null>,
  onOpen: () => void,
) {
  useEffect(() => {
    const pop = popup.current!;
    function place() {
      if (!pop.matches(":popover-open")) return;
      const r = trigger.current!.getBoundingClientRect(),
        above = r.top - pop.offsetHeight - 8,
        lowest = innerHeight - pop.offsetHeight - 8;
      pop.style.left =
        Math.max(
          8,
          Math.min(
            innerWidth - pop.offsetWidth - 8,
            r.left + r.width / 2 - pop.offsetWidth / 2,
          ),
        ) + "px";
      pop.style.top =
        (r.bottom + 8 > lowest && above >= 8
          ? above
          : Math.max(8, Math.min(lowest, r.bottom + 8))) + "px";
    }
    function handle() {
      if (pop.matches(":popover-open")) {
        place();
        onOpen();
      }
    }
    pop.addEventListener("toggle", handle);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place);
    return () => {
      pop.removeEventListener("toggle", handle);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place);
    };
  }, []);
}
// Di chuyển bằng phím mũi tên trong lưới nút có số cột cho trước.
export function moveInGrid(e: KeyboardEvent<HTMLDivElement>, columns: number) {
  const list = Array.from(e.currentTarget.querySelectorAll("button"));
  const idx = list.indexOf(e.target as HTMLButtonElement);
  const shifts: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -columns,
    ArrowDown: columns,
  };
  if (e.key in shifts) {
    e.preventDefault();
    list[idx + shifts[e.key]]?.focus();
  }
  if (e.key === "Home" || e.key === "End") {
    e.preventDefault();
    list
      .filter((b) => !b.disabled)
      .at(e.key === "Home" ? 0 : -1)
      ?.focus();
  }
}
