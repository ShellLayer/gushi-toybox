const params = new URLSearchParams(window.location.search);
export const inClassroom = window.parent !== window && params.get('tutu') === 'classroom';
export const classroomMuted = inClassroom && params.get('sound') === 'off';

if (inClassroom) {
  window.addEventListener('message', event => {
    if (event.source === window.parent && event.data?.type === 'tutu:open-classroom' && /^https?:\/\//.test(event.origin)) {
      window.parent.postMessage({ type: 'tutu:visit-ready' }, event.origin);
    }
  });
}
