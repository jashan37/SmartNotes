import { useEditorState } from '@tiptap/react';
import {
  Bold,
  Check,
  Italic,
  ListIndentDecrease,
  ListIndentIncrease,
  Strikethrough,
  TextAlignCenter,
  TextAlignEnd,
  TextAlignJustify,
  TextAlignStart,
  Underline,
} from 'lucide-react';
import {
  FONTS,
  HIGHLIGHT_COLORS,
  LIST_STYLES,
  TEXT_COLORS,
  TEXT_STYLES,
  applyStyle,
  canIndent,
  canOutdent,
  currentAlignment,
  currentFont,
  currentStyle,
  currentTextColor,
  indent,
  outdent,
  setFont,
  toggleHighlight,
  toggleTextColor,
} from '../editor/formatting.js';
import { shortcutLabel } from '../utils/platform.js';
import ToolbarButton from './ToolbarButton.jsx';

const ALIGN_BUTTONS = [
  { id: 'left', label: 'Align Left', Icon: TextAlignStart },
  { id: 'center', label: 'Align Center', Icon: TextAlignCenter },
  { id: 'right', label: 'Align Right', Icon: TextAlignEnd },
  { id: 'justify', label: 'Justify', Icon: TextAlignJustify },
];

const capitalize = (text) => text[0].toUpperCase() + text.slice(1);

// The "Aa" panel: character styles, highlight colours, block styles, alignment, indentation and font.
export default function FormatMenu({ editor, onClose }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      highlight: e.getAttributes('noteHighlight').color ?? null,
      textColor: currentTextColor(e),
      style: currentStyle(e),
      align: currentAlignment(e),
      font: currentFont(e),
      canIndent: canIndent(e),
      canOutdent: canOutdent(e),
    }),
  });

  // Block styles close the panel (like choosing from a menu); toggles keep it open.
  const pickStyle = (id) => {
    applyStyle(editor, id);
    onClose();
  };

  const chain = () => editor.chain().focus();

  return (
    <div className="format-menu">
      <div className="menu-section">
        <div className="segmented" role="group" aria-label="Text style">
          <ToolbarButton className="seg-btn" label="Bold" keys="Mod+B" active={state.bold} onClick={() => chain().toggleBold().run()}>
            <Bold />
          </ToolbarButton>
          <ToolbarButton className="seg-btn" label="Italic" keys="Mod+I" active={state.italic} onClick={() => chain().toggleItalic().run()}>
            <Italic />
          </ToolbarButton>
          <ToolbarButton className="seg-btn" label="Underline" keys="Mod+U" active={state.underline} onClick={() => chain().toggleUnderline().run()}>
            <Underline />
          </ToolbarButton>
          <ToolbarButton className="seg-btn" label="Strikethrough" keys="Shift+Mod+X" active={state.strike} onClick={() => chain().toggleStrike().run()}>
            <Strikethrough />
          </ToolbarButton>
        </div>

        <div className="swatches" role="group" aria-label="Highlight">
          {HIGHLIGHT_COLORS.map((color) => (
            <ToolbarButton
              key={color}
              className={`swatch swatch-${color}`}
              label={`${capitalize(color)} Highlight`}
              active={state.highlight === color}
              onClick={() => toggleHighlight(editor, color)}
            />
          ))}
        </div>

        <div className="text-colors" role="group" aria-label="Text colour">
          <ToolbarButton
            className="color-btn color-default"
            label="Default Text Colour"
            active={state.textColor === null}
            onClick={() => toggleTextColor(editor, null)}
          >
            A
          </ToolbarButton>
          {TEXT_COLORS.map((color) => (
            <ToolbarButton
              key={color}
              className={`color-btn text-color-${color}`}
              label={`${capitalize(color)} Text`}
              active={state.textColor === color}
              onClick={() => toggleTextColor(editor, color)}
            >
              A
            </ToolbarButton>
          ))}
        </div>
      </div>

      <div className="menu-section" role="menu" aria-label="Paragraph style">
        {TEXT_STYLES.map((style) => (
          <StyleItem key={style.id} style={style} checked={state.style === style.id} onPick={pickStyle}>
            <span className={`style-preview style-${style.id}`}>{style.label}</span>
          </StyleItem>
        ))}
      </div>

      <div className="menu-section" role="menu" aria-label="List style">
        {LIST_STYLES.map((style) => (
          <StyleItem key={style.id} style={style} checked={state.style === style.id} onPick={pickStyle}>
            <span className="list-marker" aria-hidden="true">{style.marker}</span>
            {style.label}
          </StyleItem>
        ))}
      </div>

      <div className="menu-section menu-row">
        <div className="segmented" role="group" aria-label="Alignment">
          {ALIGN_BUTTONS.map(({ id, label, Icon }) => (
            <ToolbarButton key={id} className="seg-btn" label={label} active={state.align === id} onClick={() => chain().setTextAlign(id).run()}>
              <Icon />
            </ToolbarButton>
          ))}
        </div>
        <div className="segmented" role="group" aria-label="Indentation">
          <ToolbarButton className="seg-btn" label="Decrease Indent" keys="Shift+Tab" disabled={!state.canOutdent} onClick={() => outdent(editor)}>
            <ListIndentDecrease />
          </ToolbarButton>
          <ToolbarButton className="seg-btn" label="Increase Indent" keys="Tab" disabled={!state.canIndent} onClick={() => indent(editor)}>
            <ListIndentIncrease />
          </ToolbarButton>
        </div>
      </div>

      <div className="menu-section">
        <div className="segmented fonts" role="group" aria-label="Font">
          {FONTS.map((font) => (
            <ToolbarButton
              key={font.id}
              className="seg-btn font-btn"
              label={`${font.label} Font`}
              active={state.font === font.id}
              style={font.family ? { fontFamily: font.family } : undefined}
              onClick={() => setFont(editor, font.id)}
            >
              {font.label}
            </ToolbarButton>
          ))}
        </div>
      </div>
    </div>
  );
}

function StyleItem({ style, checked, onPick, children }) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={checked}
      className="menu-item"
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => onPick(style.id)}
    >
      <span className="menu-check" aria-hidden="true">{checked && <Check />}</span>
      <span className="menu-label">{children}</span>
      <span className="menu-shortcut">{shortcutLabel(style.keys)}</span>
    </button>
  );
}
