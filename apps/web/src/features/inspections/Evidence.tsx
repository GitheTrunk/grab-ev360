import { useEffect, useState } from 'react';
import { api } from '@/api';
import { useT } from '@/app/providers/Language';
import { alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { PhotoSlot } from '@/components/ui/photo-slot';
import { useAction } from '@/hooks/useAction';

const STORED = 'Inspection photo already stored';
const LOST = 'Inspection photo unavailable. Please try again.';
type Preview = Awaited<ReturnType<typeof api.evidence>>;

export function Evidence({ requestId, canUpload }: { requestId: string; canUpload: boolean }) {
  const t = useT();
  const action = useAction((message) => message === STORED ? STORED : message.startsWith('Upload a ') ? 'Upload a valid JPEG or PNG photo up to 16 megapixels' : LOST);
  const [stored, setStored] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [file, setFile] = useState<File>();
  const invalid = file && (!['image/jpeg', 'image/png'].includes(file.type) || !file.size || file.size > 2 * 1024 * 1024);
  const duplicate = action.error === STORED;

  useEffect(() => {
    if (!preview) return;
    const timer = window.setTimeout(() => setPreview(null), preview.expiresIn * 1000);
    return () => clearTimeout(timer);
  }, [preview]);

  async function show() {
    const photo = await action.run(async () => {
      const link = await api.evidence(requestId);
      if (new URL(link.url).protocol !== 'https:') throw new Error('Invalid photo link');
      return link;
    });
    if (photo) {
      setPreview(photo);
      setStored(true);
      setFile(undefined);
    }
  }

  return (
    <details onToggle={(e) => { if (!e.currentTarget.open) setPreview(null); }}>
      <summary className="type-body-strong cursor-pointer py-2">{t('Inspection photo')}</summary>
      {canUpload && !stored && !duplicate && (
        <form className="flex flex-col items-start gap-3" onSubmit={async (event) => {
          event.preventDefault();
          if (!file || invalid) return;
          const result = await action.run(() => api.uploadEvidence(requestId, file));
          if (result?.stored) {
            setStored(true);
            setFile(undefined);
          }
        }}>
          <p className="type-body text-text-2">{t('Attach one JPEG or PNG up to 2 MB. You cannot replace it.')}</p>
          <PhotoSlot className="w-41" label={file?.name ?? t('Inspection photo')} state={action.busy ? 'uploading' : invalid ? 'error' : 'empty'} onFile={setFile} />
          {invalid && <Notice tone="error">{t('Choose a JPEG or PNG up to 2 MB.')}</Notice>}
          <Button size="m" type="submit" busy={action.busy} disabled={!file || invalid}>{t('Upload photo')}</Button>
        </form>
      )}
      {stored && <p role="status" className="text-primary-text">{t('Photo attached')}</p>}
      {preview ? (
        <>
          <img src={preview.url} alt={t('Inspection photo')} referrerPolicy="no-referrer" className="mt-2 max-h-72 rounded-button object-contain"
            onError={() => { alert.error(LOST); setPreview(null); }} />
          <Button size="m" variant="ghost" className="mt-2" onClick={() => setPreview(null)}>{t('Hide photo')}</Button>
        </>
      ) : <Button size="m" variant="ghost" className="mt-2" disabled={action.busy} onClick={show}>{t('View photo')}</Button>}
    </details>
  );
}
