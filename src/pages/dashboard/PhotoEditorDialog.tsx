import { useEffect, useRef, useState } from 'react';
import type { UserProfile } from '../../lib/accounts.ts';
import { api } from '../../lib/api.ts';
import { toast } from '../../lib/common.ts';
import { cropRectangle } from '../../lib/photoCrop.ts';
import { captureView } from '../../lib/viewContext.ts';
import { AvatarView } from './AvatarView.tsx';
import { ModalFrame } from './ModalFrame.tsx';

interface PhotoEditorDialogProps {
  user: UserProfile;
  onClose: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onDataChanged: () => void;
}

export function PhotoEditorDialog({
  user,
  onClose,
  onUserUpdated,
  onDataChanged,
}: PhotoEditorDialogProps) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [stage, setStage] = useState('Select a photo to prepare a local preview.');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const selectionRef = useRef(0);

  useEffect(() => {
    if (!image || !canvasRef.current) return;
    const { x, y, side } = cropRectangle(
      image.naturalWidth,
      image.naturalHeight,
      zoom,
      offsetX,
      offsetY,
    );
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);
    ctx.drawImage(image, x, y, side, side, 0, 0, 256, 256);
  }, [image, zoom, offsetX, offsetY]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || busy) return;
    const selected = ++selectionRef.current;
    setImage(null);
    setError('');

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Choose a PNG, JPEG or WebP image.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Choose an image no larger than 8 MB.');
      return;
    }

    setStage('Reading and preparing the image locally. Nothing has been uploaded…');
    const url = URL.createObjectURL(file);
    try {
      const candidate = new Image();
      candidate.src = url;
      await candidate.decode();
      if (selected !== selectionRef.current) return;
      if (!candidate.naturalWidth || !candidate.naturalHeight) throw new Error('Empty image');
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      setImage(candidate);
      setStage('Preview ready. Adjust the framing, then Save photo to upload.');
    } catch {
      if (selected === selectionRef.current) {
        setError('Could not process that image. Choose a different file.');
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function handleSave() {
    if (!image || busy || !canvasRef.current) return;
    const jpeg = canvasRef.current.toDataURL('image/jpeg', 0.88);
    if (!jpeg.startsWith('data:image/jpeg;base64,') || jpeg.length * 0.75 > 2 * 1024 * 1024) {
      setError('Could not prepare a photo under 2 MB. Choose another image.');
      return;
    }
    const valid = captureView();
    setBusy(true);
    setError('');
    setStage('Uploading the framed image. Wait for confirmation…');
    try {
      const res = await api.post<{ user?: UserProfile }>('/auth/avatar', { image_base64: jpeg });
      if (!valid()) return;
      if (!res.ok || !res.data?.user) {
        setError(res.error || 'Could not save photo. Try again.');
        setStage('Save was not confirmed. You can try again.');
        return;
      }
      onUserUpdated(res.data.user);
      onDataChanged();
      onClose();
      toast('Profile photo updated');
    } catch {
      if (valid()) {
        setError('Could not save photo. Try again.');
        setStage('Save was not confirmed. You can try again.');
      }
    } finally {
      if (valid()) setBusy(false);
    }
  }

  async function handleRemove() {
    if (busy) return;
    const valid = captureView();
    setBusy(true);
    setError('');
    setStage('Removing profile photo. Wait for confirmation…');
    try {
      const res = await api.delete<{ user?: UserProfile }>('/auth/avatar');
      if (!valid()) return;
      if (!res.ok || !res.data?.user) {
        setError(res.error || 'Could not remove photo.');
        setStage('Save was not confirmed. You can try again.');
        return;
      }
      onUserUpdated(res.data.user);
      onDataChanged();
      onClose();
      toast('Photo removed');
    } catch {
      if (valid()) {
        setError('Could not remove photo. Try again.');
        setStage('Save was not confirmed. You can try again.');
      }
    } finally {
      if (valid()) setBusy(false);
    }
  }

  return (
    <ModalFrame
      title="Profile photo"
      sub="Choose PNG, JPEG or WebP up to 8 MB. Adjust the framing, then save."
      user={user}
      busy={busy}
      isDirty={Boolean(image)}
      onClose={onClose}
      actions={
        <button
          type="button"
          className="btn btn-primary"
          id="btn-save-photo"
          disabled={!image || busy}
          onClick={handleSave}
        >
          {busy ? 'Saving...' : 'Save photo'}
        </button>
      }
    >
      <div className={`photo-preview-wrap${image ? ' hidden' : ''}`} id="photo-current">
        {user.avatar_url ? (
          <img
            src={user.avatar_url}
            alt="Current profile photo"
            style={{ width: 96, height: 96, borderRadius: '50%', objectFit: 'cover' }}
          />
        ) : (
          <AvatarView user={user} className="avatar xl" />
        )}
      </div>

      <canvas
        ref={canvasRef}
        id="photo-canvas"
        className={`photo-crop-canvas${image ? '' : ' hidden'}`}
        width={256}
        height={256}
        role="img"
        aria-label="Preview of the circular profile photo"
      />

      <input
        ref={fileInputRef}
        type="file"
        id="photo-file"
        accept="image/png,image/jpeg,image/webp"
        className="photo-input-hidden"
        disabled={busy}
        aria-describedby={error ? 'photo-error' : undefined}
        aria-invalid={error ? 'true' : undefined}
        onChange={handleFileChange}
      />

      <div className="flex gap-12">
        <button
          type="button"
          className="btn btn-tonal"
          id="btn-pick-photo"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
        >
          Select photo
        </button>
        {user.avatar_url && (
          <button
            type="button"
            className="btn btn-danger-text"
            id="btn-remove-photo"
            disabled={busy}
            onClick={handleRemove}
          >
            Remove photo
          </button>
        )}
      </div>

      <div className={`photo-crop-controls${image ? '' : ' hidden'}`} id="photo-controls">
        <label htmlFor="photo-zoom">
          Zoom <output id="photo-zoom-value">{Math.round(zoom * 100)}%</output>
        </label>
        <input
          id="photo-zoom"
          type="range"
          min="1"
          max="3"
          step="0.05"
          disabled={busy}
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
        />
        <label htmlFor="photo-horizontal">Horizontal position</label>
        <input
          id="photo-horizontal"
          type="range"
          min="-100"
          max="100"
          disabled={busy}
          value={offsetX}
          onChange={(e) => setOffsetX(Number(e.target.value))}
        />
        <label htmlFor="photo-vertical">Vertical position</label>
        <input
          id="photo-vertical"
          type="range"
          min="-100"
          max="100"
          disabled={busy}
          value={offsetY}
          onChange={(e) => setOffsetY(Number(e.target.value))}
        />
      </div>

      <p className="photo-editor-note">
        Processed in your browser into a 256 × 256 JPEG under 2 MB. Only the framed image is
        uploaded when you choose Save photo.
      </p>
      <p id="photo-stage" role="status">
        {stage}
      </p>
      <p className={`photo-editor-error${error ? '' : ' hidden'}`} id="photo-error" role="alert">
        {error}
      </p>
    </ModalFrame>
  );
}
