import type { ImageSpec } from '../types'

type ImageUploadPreviewProps = {
  src: string
  alt: string
  spec: ImageSpec
  /** id of the hidden file input, so "Replace" can open the picker. */
  inputId: string
  onRemove: () => void
}

/**
 * Edge-to-edge preview of an uploaded image. The box uses the slot's own aspect
 * ratio, so a correctly sized upload fills it completely with nothing cropped, and
 * Remove / Replace float over the bottom of the image.
 */
const ImageUploadPreview = ({ src, alt, spec, inputId, onRemove }: ImageUploadPreviewProps) => (
  <div
    className="relative w-full bg-slate-900/5 dark:bg-white/5"
    style={{ aspectRatio: `${spec.width} / ${spec.height}` }}
  >
    <img src={src} alt={alt} className="absolute inset-0 h-full w-full object-cover" />
    <div className="absolute inset-x-0 bottom-0 flex items-center justify-end gap-2 bg-gradient-to-t from-black/70 via-black/30 to-transparent px-3 pb-3 pt-10">
      <button
        type="button"
        onClick={onRemove}
        className="inline-flex items-center rounded-xl bg-white/90 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm transition hover:bg-white hover:text-error"
      >
        Remove
      </button>
      <label
        htmlFor={inputId}
        className="inline-flex cursor-pointer items-center rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-accent/90"
      >
        Replace
      </label>
    </div>
  </div>
)

export default ImageUploadPreview
