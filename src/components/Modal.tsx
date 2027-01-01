import { useLayoutEffect, useRef, type ReactNode } from 'react';

export function Modal({ title, className, onClose, children }: {
  title: string; className: string; onClose: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className={'parent-modal ' + className} aria-label={title}
    onCancel={e => { e.preventDefault(); onClose(); }}>{children}</dialog>;
}
