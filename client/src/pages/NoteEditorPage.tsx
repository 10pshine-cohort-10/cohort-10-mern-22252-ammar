import React, { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Save,
  Tag,
  X,
  Bold,
  Italic,
  Strikethrough,
  Underline as UnderlineIcon,
  Code,
  FileCode,
  Quote,
  Highlighter,
  Superscript as SuperscriptIcon,
  Subscript as SubscriptIcon,
  List,
  ListOrdered,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Link as LinkIcon,
  ImagePlus,
  Undo,
  Redo,
  Sun,
  Moon,
} from "lucide-react";
import { useEditor, useEditorState, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Link from "@tiptap/extension-link";
import Underline from "@tiptap/extension-underline";
import Highlight from "@tiptap/extension-highlight";
import TextAlign from "@tiptap/extension-text-align";
import Superscript from "@tiptap/extension-superscript";
import Subscript from "@tiptap/extension-subscript";
import Image from "@tiptap/extension-image";
import Swal from "sweetalert2";
import { AxiosError } from "axios";
import { notesService } from "@/services/notes/notesService";
import { cn } from "@/utils";

interface ToolbarButtonProps {
  title: string;
  onClick: () => void;
  isActive?: boolean;
  disabled?: boolean;
  isDark?: boolean;
  children: React.ReactNode;
}

const ToolbarButton: React.FC<ToolbarButtonProps> = ({
  title,
  onClick,
  isActive = false,
  disabled = false,
  isDark = false,
  children,
}) => (
  <button
    type="button"
    title={title}
    aria-label={title}
    aria-pressed={isActive}
    onClick={onClick}
    disabled={disabled}
    className={cn(
      "w-8 h-8 rounded-xl flex items-center justify-center transition-all disabled:opacity-30",
      isActive
        ? "bg-[#0a2647] text-white shadow-sm"
        : isDark
          ? "hover:bg-slate-800 text-slate-300"
          : "hover:bg-slate-200 text-slate-700"
    )}
  >
    {children}
  </button>
);

export const NoteEditorPage: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Work");
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(Boolean(id));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [noteVersion, setNoteVersion] = useState<number | null>(null);
  const [isDarkEditor, setIsDarkEditor] = useState(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        bulletList: {
          keepMarks: true,
          keepAttributes: false,
          HTMLAttributes: {
            class: "list-disc pl-6 space-y-1 my-2",
          },
        },
        orderedList: {
          keepMarks: true,
          keepAttributes: false,
          HTMLAttributes: {
            class: "list-decimal pl-6 space-y-1 my-2",
          },
        },
        heading: {
          levels: [1, 2, 3, 4],
          HTMLAttributes: {
            class: "font-extrabold my-2",
          },
        },
      }),
      Placeholder.configure({
        placeholder:
          "Write your note here... supports headings, bold, italic, underline, highlights, code, lists, alignment, and images.",
      }),
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          class: "text-[#2c62b0] underline font-medium",
        },
      }),
      Underline,
      Highlight.configure({ multicolor: false }),
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Superscript,
      Subscript,
      Image.configure({
        inline: false,
        allowBase64: false,
      }),
    ],
    editorProps: {
      attributes: {
        class: "prose prose-slate max-w-none focus:outline-none min-h-[320px] text-sm leading-relaxed",
      },
    },
    content: "",
    shouldRerenderOnTransaction: true,
  });

  useEffect(() => {
    if (!id) {
      setTitle("");
      setCategory("Work");
      setTags([]);
      setLoadError(null);
      setIsLoading(false);
      if (editor) {
        editor.commands.clearContent();
      }
      return;
    }

    let isCurrentRequest = true;
    setIsLoading(true);
    setLoadError(null);
    const fetchNote = async () => {
      try {
        const res = await notesService.getNoteById(id);
        if (!isCurrentRequest) return;
        if (res.success && res.data) {
          setTitle(res.data.title);
          setNoteVersion(res.data.__v);
          setCategory(res.data.category || "Work");
          setTags(res.data.tags || []);
          if (editor) {
            editor.commands.setContent(res.data.content);
          }
        }
      } catch (err) {
        if (!isCurrentRequest) return;
        console.error("Failed to load note", err);
        setLoadError("Failed to load note from server. To prevent data corruption, editing is disabled.");
        void Swal.fire({
          icon: "error",
          title: "Load Failed",
          text: "Could not load note from MongoDB. Please check connection and retry.",
        });
      } finally {
        if (isCurrentRequest) setIsLoading(false);
      }
    };
    if (editor) {
      void fetchNote();
    }
    return () => {
      isCurrentRequest = false;
    };
  }, [id, editor, retryCount]);

  const handleAddTag = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && tagInput.trim()) {
      e.preventDefault();
      if (!tags.includes(tagInput.trim())) {
        setTags([...tags, tagInput.trim()]);
      }
      setTagInput("");
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter((t) => t !== tagToRemove));
  };

  const handleSetLink = () => {
    if (!editor) return;
    const previousUrl = editor.getAttributes("link").href;
    const url = window.prompt("Enter URL:", previousUrl);

    if (url === null) return;
    if (url.trim() === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    const normalized = url.trim();
    if (!/^https?:\/\//i.test(normalized) && !normalized.startsWith("/")) {
      void Swal.fire({
        icon: "warning",
        title: "Invalid URL",
        text: "Please enter a valid http:// or https:// URL.",
        confirmButtonColor: "#0a2647",
      });
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: normalized }).run();
  };

  const handleAddImage = () => {
    if (!editor) return;
    const url = window.prompt("Enter image URL (https://...):");
    if (!url || !url.trim()) return;
    const normalized = url.trim();
    if (!/^https?:\/\//i.test(normalized)) {
      void Swal.fire({
        icon: "warning",
        title: "Invalid Image URL",
        text: "Please enter a valid http:// or https:// image URL.",
        confirmButtonColor: "#0a2647",
      });
      return;
    }
    editor.chain().focus().setImage({ src: normalized }).run();
  };

  const activeHeadingValue = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => {
      if (!currentEditor) return "p";
      const headingLevel = ([1, 2, 3, 4] as const).find((level) =>
        currentEditor.isActive("heading", { level })
      );
      if (headingLevel) return String(headingLevel);
      return currentEditor.isActive("paragraph") ? "p" : "other";
    },
  });

  const handleHeadingChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    if (!editor) return;
    const val = e.target.value;
    if (val === "p") {
      editor.chain().focus().setParagraph().run();
    } else {
      const level = Number(val) as 1 | 2 | 3 | 4;
      editor.chain().focus().toggleHeading({ level }).run();
    }
  };

  const handleSave = async () => {
    if (!title.trim()) {
      void Swal.fire({
        icon: "warning",
        title: "Title Required",
        text: "Please enter a title for your note before saving.",
        confirmButtonColor: "#0a2647",
      });
      return;
    }

    setIsSaving(true);
    try {
      const contentHtml = editor?.getHTML() || "";
      if (id) {
        if (noteVersion === null) {
          throw new Error("The loaded note revision is missing. Reload the note before saving.");
        }
        await notesService.updateNote(id, {
          title: title.trim(),
          content: contentHtml,
          contentFormatVersion: 2,
          expectedVersion: noteVersion,
          category,
          tags,
        });
      } else {
        await notesService.createNote({
          title: title.trim(),
          content: contentHtml,
          contentFormatVersion: 2,
          category,
          tags,
        });
      }

      await Swal.fire({
        icon: "success",
        title: "Saved!",
        text: "Your note has been saved to MongoDB.",
        timer: 1500,
        showConfirmButton: false,
        customClass: {
          popup: "rounded-3xl font-['Plus_Jakarta_Sans',sans-serif]",
        },
      });

      void navigate("/notes");
    } catch (err) {
      console.error("Save note error:", err);
      const serverMessage =
        err instanceof AxiosError && typeof err.response?.data?.message === "string"
          ? err.response.data.message
          : null;
      void Swal.fire({
        icon: "error",
        title: "Save Failed",
        text: serverMessage ?? "Failed to save note. Check your connection and try again.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center text-slate-400 text-sm">
        <div className="flex items-center gap-2.5">
          <div className="w-4 h-4 border-2 border-[#2c62b0] border-t-transparent rounded-full animate-spin" />
          <span>Loading note from MongoDB...</span>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#f8fafc] font-['Plus_Jakarta_Sans',sans-serif] flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-8 max-w-md w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center mx-auto text-xl font-bold">
            !
          </div>
          <h2 className="text-lg font-bold text-slate-800">Note Could Not Be Loaded</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            {loadError}
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              onClick={() => navigate("/notes")}
              className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition-colors"
            >
              Back to Notes
            </button>
            <button
              onClick={() => {
                setRetryCount((prev) => prev + 1);
              }}
              className="px-4 py-2 rounded-xl bg-[#0a2647] text-white text-xs font-semibold hover:bg-[#081e38] transition-colors"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] font-['Plus_Jakarta_Sans',sans-serif] p-6 lg:p-10 flex flex-col justify-between">
      <div className="max-w-4xl w-full mx-auto bg-white rounded-3xl border border-slate-100 shadow-sm p-8 space-y-6">
        {/* Top Header Bar */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <button
            onClick={() => navigate("/notes")}
            className="flex items-center gap-2 text-slate-600 hover:text-slate-900 text-sm font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate("/notes")}
              className="px-4 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
            >
              Cancel
            </button>

            <button
              onClick={handleSave}
              disabled={isSaving}
              className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#0a2647] hover:bg-[#081e38] text-white text-xs font-semibold shadow-md shadow-[#0a2647]/20 active:scale-[0.98] transition-all disabled:opacity-70"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? "Saving..." : "Save Note"}</span>
            </button>
          </div>
        </div>

        {/* Title Input */}
        <div>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Note Title..."
            className="w-full text-2xl font-extrabold text-slate-800 placeholder:text-slate-300 focus:outline-none"
          />
        </div>

        {/* Professional TipTap Toolbar matching Simple Editor */}
        {editor && (
          <div
            className={cn(
              "flex flex-wrap items-center justify-between gap-2 p-2 rounded-2xl border text-xs shadow-sm transition-colors",
              isDarkEditor
                ? "bg-[#111318] border-slate-800 text-slate-300"
                : "bg-slate-50 border-slate-200/80 text-slate-600"
            )}
          >
            <div className="flex flex-wrap items-center gap-1">
              {/* Undo / Redo */}
              <ToolbarButton
                title="Undo"
                onClick={() => editor.chain().focus().undo().run()}
                disabled={!editor.can().undo()}
                isDark={isDarkEditor}
              >
                <Undo className="w-4 h-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Redo"
                onClick={() => editor.chain().focus().redo().run()}
                disabled={!editor.can().redo()}
                isDark={isDarkEditor}
              >
                <Redo className="w-4 h-4" />
              </ToolbarButton>

              <div className={cn("w-px h-5 mx-1", isDarkEditor ? "bg-slate-700" : "bg-slate-300")} />

              {/* Heading Dropdown */}
              <select
                aria-label="Text style"
                value={activeHeadingValue}
                onChange={handleHeadingChange}
                className={cn(
                  "h-8 px-2 rounded-xl text-xs font-semibold focus:outline-none cursor-pointer transition-colors",
                  isDarkEditor
                    ? "bg-slate-800 text-slate-200 hover:bg-slate-700"
                    : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                )}
              >
                <option value="p">Paragraph</option>
                <option value="other" disabled>Other block</option>
                <option value="1">H1</option>
                <option value="2">H2</option>
                <option value="3">H3</option>
                <option value="4">H4</option>
              </select>

              {/* Lists, Blockquote, Code Block */}
              <ToolbarButton
                title="Bullet List"
                onClick={() => editor.chain().focus().toggleBulletList().run()}
                isActive={editor.isActive("bulletList")}
                isDark={isDarkEditor}
              >
                <List className="w-4 h-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Numbered List"
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
                isActive={editor.isActive("orderedList")}
                isDark={isDarkEditor}
              >
                <ListOrdered className="w-4 h-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Blockquote"
                onClick={() => editor.chain().focus().toggleBlockquote().run()}
                isActive={editor.isActive("blockquote")}
                isDark={isDarkEditor}
              >
                <Quote className="w-4 h-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Code Block"
                onClick={() => editor.chain().focus().toggleCodeBlock().run()}
                isActive={editor.isActive("codeBlock")}
                isDark={isDarkEditor}
              >
                <FileCode className="w-4 h-4" />
              </ToolbarButton>

              <div className={cn("w-px h-5 mx-1", isDarkEditor ? "bg-slate-700" : "bg-slate-300")} />

              {/* Inline Formatting */}
              <ToolbarButton
                title="Bold (Ctrl+B)"
                onClick={() => editor.chain().focus().toggleBold().run()}
                isActive={editor.isActive("bold")}
                isDark={isDarkEditor}
              >
                <Bold className="w-4 h-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Italic (Ctrl+I)"
                onClick={() => editor.chain().focus().toggleItalic().run()}
                isActive={editor.isActive("italic")}
                isDark={isDarkEditor}
              >
                <Italic className="w-4 h-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Strikethrough"
                onClick={() => editor.chain().focus().toggleStrike().run()}
                isActive={editor.isActive("strike")}
                isDark={isDarkEditor}
              >
                <Strikethrough className="w-4 h-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Inline Code"
                onClick={() => editor.chain().focus().toggleCode().run()}
                isActive={editor.isActive("code")}
                isDark={isDarkEditor}
              >
                <Code className="w-4 h-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Underline (Ctrl+U)"
                onClick={() => editor.chain().focus().toggleUnderline().run()}
                isActive={editor.isActive("underline")}
                isDark={isDarkEditor}
              >
                <UnderlineIcon className="w-4 h-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Highlight"
                onClick={() => editor.chain().focus().toggleHighlight().run()}
                isActive={editor.isActive("highlight")}
                isDark={isDarkEditor}
              >
                <Highlighter className="w-4 h-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Insert Link"
                onClick={handleSetLink}
                isActive={editor.isActive("link")}
                isDark={isDarkEditor}
              >
                <LinkIcon className="w-4 h-4" />
              </ToolbarButton>

              <div className={cn("w-px h-5 mx-1", isDarkEditor ? "bg-slate-700" : "bg-slate-300")} />

              {/* Superscript / Subscript */}
              <ToolbarButton
                title="Superscript"
                onClick={() => editor.chain().focus().toggleSuperscript().run()}
                isActive={editor.isActive("superscript")}
                isDark={isDarkEditor}
              >
                <SuperscriptIcon className="w-4 h-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Subscript"
                onClick={() => editor.chain().focus().toggleSubscript().run()}
                isActive={editor.isActive("subscript")}
                isDark={isDarkEditor}
              >
                <SubscriptIcon className="w-4 h-4" />
              </ToolbarButton>

              <div className={cn("w-px h-5 mx-1", isDarkEditor ? "bg-slate-700" : "bg-slate-300")} />

              {/* Text Alignment */}
              <ToolbarButton
                title="Align Left"
                onClick={() => editor.chain().focus().setTextAlign("left").run()}
                isActive={editor.isActive({ textAlign: "left" })}
                isDark={isDarkEditor}
              >
                <AlignLeft className="w-4 h-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Align Center"
                onClick={() => editor.chain().focus().setTextAlign("center").run()}
                isActive={editor.isActive({ textAlign: "center" })}
                isDark={isDarkEditor}
              >
                <AlignCenter className="w-4 h-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Align Right"
                onClick={() => editor.chain().focus().setTextAlign("right").run()}
                isActive={editor.isActive({ textAlign: "right" })}
                isDark={isDarkEditor}
              >
                <AlignRight className="w-4 h-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Align Justify"
                onClick={() => editor.chain().focus().setTextAlign("justify").run()}
                isActive={editor.isActive({ textAlign: "justify" })}
                isDark={isDarkEditor}
              >
                <AlignJustify className="w-4 h-4" />
              </ToolbarButton>

              <div className={cn("w-px h-5 mx-1", isDarkEditor ? "bg-slate-700" : "bg-slate-300")} />

              {/* Add Image */}
              <button
                type="button"
                title="Add Image"
                onClick={handleAddImage}
                className={cn(
                  "h-8 px-2.5 rounded-xl flex items-center gap-1.5 font-semibold transition-all",
                  isDarkEditor
                    ? "hover:bg-slate-800 text-slate-300"
                    : "hover:bg-slate-200 text-slate-700"
                )}
              >
                <ImagePlus className="w-4 h-4" />
                <span>Add</span>
              </button>
            </div>

            {/* Editor Light/Dark Mode Toggle */}
            <ToolbarButton
              title={isDarkEditor ? "Switch to Light Editor" : "Switch to Dark Editor"}
              onClick={() => setIsDarkEditor((prev) => !prev)}
              isDark={isDarkEditor}
            >
              {isDarkEditor ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </ToolbarButton>
          </div>
        )}

        {/* Editor Area with explicit list & prose styles */}
        <div
          className={cn(
            "p-6 rounded-2xl border min-h-[340px] transition-colors",
            isDarkEditor
              ? "bg-[#111318] border-slate-800 text-slate-200 tiptap-dark"
              : "bg-slate-50/50 border-slate-100 text-slate-700"
          )}
        >
          <EditorContent editor={editor} />
        </div>

        {/* Tags Section */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-600 flex items-center gap-1.5 mr-2">
            <Tag className="w-3.5 h-3.5 text-slate-400" />
            Tags:
          </span>

          {tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#e8f0fa] text-[#0a2647] text-xs font-semibold"
            >
              {tag}
              <button
                type="button"
                onClick={() => handleRemoveTag(tag)}
                className="hover:text-[#2c62b0]"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}

          <input
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={handleAddTag}
            placeholder="Add tag and press Enter..."
            className="text-xs bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-1 text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#2c62b0]"
          />
        </div>
      </div>
    </div>
  );
};
