import { Image as ImageIcon, ScanText } from 'lucide-react';
import { useRef } from 'react';

// The photo button's menu: add a photo, or turn a photo of handwriting into text.
export default function MediaMenu({ onChoosePhoto, onScan, onClose }) {
  const photoInput = useRef(null);
  const scanInput = useRef(null);

  const handleFile = (handler) => (event) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // so choosing the same file again still triggers a change
    if (!file) return;
    onClose();
    handler(file);
  };

  return (
    <div className="media-menu" role="menu" aria-label="Photos">
      <button
        type="button"
        role="menuitem"
        className="menu-item plain"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => photoInput.current.click()}
      >
        <ImageIcon className="menu-icon" aria-hidden="true" />
        Choose Photo…
      </button>
      <button
        type="button"
        role="menuitem"
        className="menu-item plain"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => scanInput.current.click()}
      >
        <ScanText className="menu-icon" aria-hidden="true" />
        <span className="menu-label-stack">
          Scan Handwriting…
          <span className="menu-hint">Turns a photo of writing into text</span>
        </span>
      </button>

      <input ref={photoInput} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={handleFile(onChoosePhoto)} />
      <input ref={scanInput} type="file" accept="image/*" hidden onChange={handleFile(onScan)} />
    </div>
  );
}
