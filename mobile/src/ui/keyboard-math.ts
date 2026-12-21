// Room kept between a revealed field's last line and the keyboard.
const keyboardGap = 16;

/** How far to scroll down so a box ending at boxBottom sits above a keyboard starting at keyboardTop. */
export function scrollToReveal(boxBottom: number, keyboardTop: number) {
  return Math.max(0, boxBottom + keyboardGap - keyboardTop);
}
