const params = new URLSearchParams(window.location.search);
export const inClassroom = window.parent !== window && params.get('tutu') === 'classroom';
export const classroomMuted = inClassroom && params.get('sound') === 'off';

let hostOrigin: string | undefined;

export function returnToClassroom() {
  if (!hostOrigin) return false;
  window.parent.postMessage({ type: 'tutu:back-to-class' }, hostOrigin);
  return true;
}

if (inClassroom) {
  document.documentElement.classList.add('tutu-classroom');
  window.addEventListener('message', event => {
    if (event.source === window.parent && event.data?.type === 'tutu:open-classroom' && /^https?:\/\//.test(event.origin)) {
      if (event.data.classroomBack) hostOrigin = event.origin;
      window.parent.postMessage({ type: 'tutu:visit-ready' }, event.origin);
    }
  });
}
