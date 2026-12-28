import type { AppScreen } from './types';

const params = new URLSearchParams(location.search);
export const inClassroom = window.parent !== window && params.get('tutu') === 'classroom';
export let classroomMuted = inClassroom && params.get('sound') === 'off';
let hostOrigin: string | undefined;
let classroomBack = false;
let lastView: { section: string; resting: boolean } | undefined;
const listeners = new Set<() => void>();

export const getClassroomMute = () => classroomMuted;
export function subscribeClassroomMute(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function setSound(enabled: boolean) {
  if (classroomMuted === !enabled) return;
  classroomMuted = !enabled;
  const url = new URL(location.href);
  url.searchParams.set('sound', enabled ? 'on' : 'off');
  history.replaceState(history.state, '', url);
  listeners.forEach(listener => listener());
}

export function requestClassroomSound() {
  if (!hostOrigin || !classroomMuted) return;
  // Start on the child's actual tap so Safari can authorize the same media element.
  setSound(true);
  window.parent.postMessage({ type: 'tutu:enable-sound' }, hostOrigin);
}

export function returnToClassroom() {
  if (!hostOrigin || !classroomBack) return false;
  window.parent.postMessage({ type: 'tutu:back-to-class' }, hostOrigin);
  return true;
}

function publishView() {
  if (hostOrigin && lastView) {
    window.parent.postMessage({ type: 'tutu:classroom-state', ...lastView }, hostOrigin);
  }
}

export function reportClassroomView(screen: AppScreen, resting: boolean) {
  if (!inClassroom) return;
  // A relay isn't the poem's story. The host should still accept a tap on that poem's tab.
  const section = screen.kind === 'home' ? 'books'
    : screen.kind === 'poem' || screen.kind === 'reward' || screen.kind === 'mic' ? screen.poemId : screen.kind;
  lastView = { section, resting };
  publishView();
}

export type ClassroomPage = 'yonge' | 'jiangnan' | 'chunxiao' | 'books' | 'garden';

export function connectClassroom(open: (section: ClassroomPage) => void) {
  if (!inClassroom) return;
  const origin = document.referrer ? new URL(document.referrer).origin : null;

  function receive(event: MessageEvent) {
    if (event.source !== window.parent || !/^https?:\/\//.test(event.origin)) return;
    if (origin && origin !== 'null' && event.origin !== origin) return;
    const message = event.data;
    if (message?.type === 'tutu:open-classroom') {
      hostOrigin = event.origin;
      classroomBack = message.classroomBack === true;
      window.parent.postMessage({ type: 'tutu:visit-ready', classroomNavigation: true }, event.origin);
      publishView();
    }
    if (event.origin !== hostOrigin) return;
    if (message?.type === 'tutu:classroom-sound' && typeof message.enabled === 'boolean') {
      setSound(message.enabled);
    }
    if (message?.type === 'tutu:classroom-go' && !lastView?.resting) {
      const section = message.section;
      if (section === 'yonge' || section === 'jiangnan' || section === 'chunxiao' ||
        section === 'books' || section === 'garden') open(section);
    }
  }

  function onEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open], [role="dialog"]')) return;
    if (returnToClassroom()) event.preventDefault();
  }

  window.addEventListener('message', receive);
  window.addEventListener('keydown', onEscape);
  // A slow image can hold the iframe load event long after the controls are usable.
  if (origin && /^https?:\/\//.test(origin)) window.parent.postMessage({ type: 'tutu:classroom-online' }, origin);
  return () => {
    window.removeEventListener('message', receive);
    window.removeEventListener('keydown', onEscape);
  };
}

if (inClassroom) document.documentElement.classList.add('tutu-classroom');
