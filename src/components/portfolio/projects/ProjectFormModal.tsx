import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import Modal from '../../common/Modal'
import ProjectDetailsStep from './steps/step1'
import ProjectOverviewStep from './steps/step2'
import ProjectMediaStep from './steps/step3'
import MockupUploadsStep from './steps/step4'
import TestimonialFooterStep from './steps/step5'
import PreviewStep from './steps/step6'
import {
  IMAGE_SPECS,
  MAX_KEYWORDS,
  MAX_MEDIA_ASSET_SIZE,
  MAX_THUMBNAIL_SIZE,
  MEDIA_UPLOAD_FORMATS_LABEL,
  MEDIA_UPLOAD_MIME_TYPES,
  PROJECT_KEYWORD_OPTIONS,
  normalizeWebsiteUrl,
  validateImageDimensions,
  validatePreviewDimensions,
  type ImageSpec,
  type Project,
  type ProjectDetailsFormValues,
  type ProjectDetailsStepPayload,
  type ProjectKeywordOption,
  type ProjectMediaField,
} from './types'

type ProjectFormModalProps = {
  isOpen: boolean
  mode: 'create' | 'edit'
  initialProject: Project | null
  keywordOptions?: ProjectKeywordOption[]
  onClose: () => void
  onSubmit: (payload: ProjectDetailsStepPayload) => Promise<void> | void
}

type FieldErrorKey =
  | 'title'
  | 'year'
  | 'category'
  | 'shortDescription'
  | 'overviewDescription'
  | 'scopeOfWork'
  | 'industries'
  | 'thumbnail'
  | 'keywords'
  | 'clientMockup'
  | 'brandingMockup'
  | 'brandingMockupSecondary'
  | 'badgeName'
  | 'brandTitle'
  | 'brandDescription'
  | 'landscapeMockup'
  | 'websiteMockup'
  | 'websiteUrl'
  | 'websiteTitle'
  | 'websiteDescription'
  | 'testimonialFeedback'
  | 'testimonialClientName'
  | 'testimonialDesignation'
  | 'footerMockup'

type MediaFieldKey = ProjectMediaField

const defaultValues: ProjectDetailsFormValues = {
  title: '',
  year: '',
  category: '',
  shortDescription: '',
  overviewDescription: '',
  scopeOfWork: '',
  industries: '',
  keywords: [],
  primaryColor: '#2A2A76',
  secondaryColor: '#C3C3C3',
  accentColor: '#EF5A2B',
  badgeName: '',
  brandTitle: '',
  brandDescription: '',
  landscapeMockupPreview: null,
  websiteMockupPreview: null,
  websiteUrl: '',
  websiteTitle: '',
  websiteDescription: '',
  isWebsiteEnabled: true,
  testimonialFeedback: '',
  testimonialClientName: '',
  testimonialDesignation: '',
  footerMockupPreview: null,
  thumbnailFile: null,
  thumbnailPreview: null,
  clientMockupFile: null,
  clientMockupPreview: null,
  brandingMockupFile: null,
  brandingMockupPreview: null,
  brandingMockupSecondaryFile: null,
  brandingMockupSecondaryPreview: null,
}

const readFileAsDataURL = (file: File) => {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(new Error('Failed to read file'))
    reader.readAsDataURL(file)
  })
}

const buildInitialValues = (project: Project | null): ProjectDetailsFormValues => {
  if (!project) {
    return { ...defaultValues }
  }

  return {
    title: project.title,
    year: project.year ?? '',
    category: project.category,
    shortDescription: project.shortDescription,
    overviewDescription: project.overviewDescription,
    scopeOfWork: project.scopeOfWork,
    industries: project.industries,
    keywords: project.keywords,
    primaryColor: project.primaryColor || defaultValues.primaryColor,
    secondaryColor: project.secondaryColor || defaultValues.secondaryColor,
    accentColor: project.accentColor || defaultValues.accentColor,
    badgeName: project.badgeName,
    brandTitle: project.brandTitle,
    brandDescription: project.brandDescription,
    landscapeMockupPreview: project.landscapeMockupUrl,
    websiteMockupPreview: project.websiteMockupUrl,
    websiteUrl: project.websiteUrl,
    websiteTitle: project.websiteTitle,
    websiteDescription: project.websiteDescription,
    isWebsiteEnabled: project.isWebsiteEnabled,
    testimonialFeedback: project.testimonialFeedback,
    testimonialClientName: project.testimonialClientName,
    testimonialDesignation: project.testimonialDesignation,
    footerMockupPreview: project.footerMockupUrl,
    thumbnailFile: null,
    thumbnailPreview: project.thumbnailUrl || null,
    clientMockupFile: null,
    clientMockupPreview: project.clientMockupUrl,
    brandingMockupFile: null,
    brandingMockupPreview: project.brandingMockupUrl,
    brandingMockupSecondaryFile: null,
    brandingMockupSecondaryPreview: project.brandingMockupSecondaryUrl,
  }
}

const steps = [
  {
    id: 'details',
    label: 'Project details',
    description: 'Title, category, teaser copy, thumbnail, and keywords.',
  },
  {
    id: 'overview',
    label: 'Project overview',
    description: 'Longer overview, scope of work, and industries.',
  },
  {
    id: 'branding-media',
    label: 'Branding media',
    description: 'Client mockup, branding frames, and brand identity.',
  },
  {
    id: 'mockups',
    label: 'Mockup uploads',
    description: 'Landscape and website mockups, live URL, and visibility.',
  },
  {
    id: 'testimonial',
    label: 'Testimonials & footer',
    description: 'Client feedback and a footer brand strip.',
  },
  {
    id: 'preview',
    label: 'Preview & submit',
    description: 'Review a hero-style preview before saving.',
  },
]

const ProjectFormModal = ({
  isOpen,
  mode,
  initialProject,
  keywordOptions = PROJECT_KEYWORD_OPTIONS,
  onClose,
  onSubmit,
}: ProjectFormModalProps) => {
  const [values, setValues] = useState<ProjectDetailsFormValues>(() => buildInitialValues(initialProject))
  const [errors, setErrors] = useState<Partial<Record<FieldErrorKey, string>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [isSubmitting, setSubmitting] = useState(false)
  const [activeStepIndex, setActiveStepIndex] = useState(0)
  const [isPreloadingImages, setIsPreloadingImages] = useState(false)

  const fileInputResetToken = useRef(0)
  // Data URLs produced by the edit-mode preload, keyed by preview field. Lets the
  // step validators tell a saved image (skip ratio check) from a fresh upload.
  const preloadedPreviews = useRef<Partial<Record<keyof ProjectDetailsFormValues, string>>>({})
  const clientMockupInputResetToken = useRef(0)
  const brandingMockupInputResetToken = useRef(0)
  const brandingMockupSecondaryInputResetToken = useRef(0)

  useEffect(() => {
    if (!isOpen) {
      return
    }
    setValues(buildInitialValues(initialProject))
    setErrors({})
    setFormError(null)
    fileInputResetToken.current += 1
    clientMockupInputResetToken.current += 1
    brandingMockupInputResetToken.current += 1
    brandingMockupSecondaryInputResetToken.current += 1
    setActiveStepIndex(0)
  }, [initialProject, isOpen])

  // On edit, preload every existing image URL into a data URL up front so the submit
  // payload always contains real blobs (avoids race/CORS issues at submit time).
  useEffect(() => {
    if (!isOpen || !initialProject) {
      setIsPreloadingImages(false)
      return
    }
    const controller = new AbortController()
    preloadedPreviews.current = {}

    // Fetch the original bytes rather than re-encoding through a canvas, so the file
    // keeps its format and size (a canvas PNG of a 2MB JPEG can be several times larger).
    const loadImageAsDataUrl = async (url: string): Promise<string | null> => {
      if (url.startsWith('data:')) return url
      try {
        const response = await fetch(url, { signal: controller.signal })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const blob = await response.blob()
        return await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result as string)
          reader.onerror = () => reject(new Error('Failed to read image'))
          reader.readAsDataURL(blob)
        })
      } catch (err) {
        if (!controller.signal.aborted) {
          console.warn('[portfolio edit] failed to preload image', url, err)
        }
        return null
      }
    }

    const slots: Array<[
      | 'thumbnailPreview'
      | 'clientMockupPreview'
      | 'brandingMockupPreview'
      | 'brandingMockupSecondaryPreview'
      | 'landscapeMockupPreview'
      | 'websiteMockupPreview'
      | 'footerMockupPreview',
      string | null,
    ]> = [
      ['thumbnailPreview', initialProject.thumbnailUrl || null],
      ['clientMockupPreview', initialProject.clientMockupUrl],
      ['brandingMockupPreview', initialProject.brandingMockupUrl],
      ['brandingMockupSecondaryPreview', initialProject.brandingMockupSecondaryUrl],
      ['landscapeMockupPreview', initialProject.landscapeMockupUrl],
      ['websiteMockupPreview', initialProject.websiteMockupUrl],
      ['footerMockupPreview', initialProject.footerMockupUrl],
    ]

    setIsPreloadingImages(true)
    ;(async () => {
      const resolved = await Promise.all(
        slots.map(([, url]) => (url ? loadImageAsDataUrl(url) : Promise.resolve(null))),
      )
      if (controller.signal.aborted) return
      setValues((prev) => {
        const next = { ...prev }
        slots.forEach(([key, originalUrl], idx) => {
          const dataUrl = resolved[idx]
          // Only swap in the preloaded copy if the user hasn't already replaced or
          // removed this image while the preload was in flight.
          if (dataUrl && prev[key] === originalUrl) {
            next[key] = dataUrl
            preloadedPreviews.current[key] = dataUrl
          }
        })
        return next
      })
      setIsPreloadingImages(false)
    })()

    return () => {
      controller.abort()
      // Never leave the submit button stuck on "Preparing images…" if the modal
      // closes (or switches project) mid-preload.
      setIsPreloadingImages(false)
    }
  }, [initialProject, isOpen])

  const handleFieldChange = <
    K extends
      | 'title'
      | 'year'
      | 'category'
      | 'shortDescription'
      | 'overviewDescription'
      | 'scopeOfWork'
      | 'industries'
      | 'badgeName'
      | 'brandTitle'
      | 'brandDescription'
      | 'websiteUrl'
      | 'websiteTitle'
      | 'websiteDescription'
      | 'testimonialFeedback'
      | 'testimonialClientName'
      | 'testimonialDesignation',
  >(
    field: K,
    value: ProjectDetailsFormValues[K],
  ) => {
    setValues((prev) => ({
      ...prev,
      [field]: value,
    }))
    setErrors((prev) => ({
      ...prev,
      [field]: undefined,
    }))
  }

  const handleKeywordsToggle = (keyword: string) => {
    setValues((prev) => {
      const isSelected = prev.keywords.includes(keyword)
      if (isSelected) {
        return {
          ...prev,
          keywords: prev.keywords.filter((item) => item !== keyword),
        }
      }
      if (prev.keywords.length >= MAX_KEYWORDS) {
        return prev
      }
      return {
        ...prev,
        keywords: [...prev.keywords, keyword],
      }
    })
    setErrors((prev) => ({
      ...prev,
      keywords: undefined,
    }))
  }

  const handleColorChange = (
    field: 'primaryColor' | 'secondaryColor' | 'accentColor',
    value: string,
  ) => {
    setValues((prev) => ({
      ...prev,
      [field]: value,
    }))
  }

  // Type, size and dimension checks shared by every image upload. Returns an error
  // message, or null if the file is acceptable.
  const validateUploadFile = async (
    file: File,
    spec: ImageSpec,
    allowedMimeTypes: string[],
    formatsLabel: string,
    maxSize: number,
  ): Promise<string | null> => {
    if (!allowedMimeTypes.includes(file.type.toLowerCase())) {
      return `${spec.label} must be ${formatsLabel}.`
    }
    if (file.size > maxSize) {
      return `${spec.label} must be ${Math.round(maxSize / (1024 * 1024))}MB or smaller.`
    }
    const dimensionCheck = await validateImageDimensions(file, spec)
    return dimensionCheck.ok ? null : dimensionCheck.error
  }

  // Landscape, website and footer mockups: a File uploads/replaces, null removes.
  const handleSimpleMockupChange = async (
    field: 'landscapeMockup' | 'websiteMockup' | 'footerMockup',
    file: File | null,
  ) => {
    const previewKey = `${field}Preview` as const
    if (!file) {
      setValues((prev) => ({ ...prev, [previewKey]: null }))
      setErrors((prev) => ({ ...prev, [field]: undefined }))
      return
    }
    const error = await validateUploadFile(
      file,
      IMAGE_SPECS[field],
      MEDIA_UPLOAD_MIME_TYPES,
      MEDIA_UPLOAD_FORMATS_LABEL,
      MAX_MEDIA_ASSET_SIZE,
    )
    if (error) {
      setErrors((prev) => ({ ...prev, [field]: error }))
      return
    }
    try {
      const preview = await readFileAsDataURL(file)
      setValues((prev) => ({ ...prev, [previewKey]: preview }))
      setErrors((prev) => ({ ...prev, [field]: undefined }))
    } catch (error) {
      setErrors((prev) => ({
        ...prev,
        [field]: error instanceof Error ? error.message : `Failed to process ${IMAGE_SPECS[field].label.toLowerCase()}.`,
      }))
    }
  }

  const handleLandscapeMockupChange = (file: File | null) => handleSimpleMockupChange('landscapeMockup', file)
  const handleWebsiteMockupChange = (file: File | null) => handleSimpleMockupChange('websiteMockup', file)
  const handleFooterMockupChange = (file: File | null) => handleSimpleMockupChange('footerMockup', file)

  const handleWebsiteVisibilityToggle = () => {
    setValues((prev) => ({
      ...prev,
      isWebsiteEnabled: !prev.isWebsiteEnabled,
    }))
  }

  // `file` is always a real upload — a cancelled file picker is ignored by the step
  // component, so it can never wipe the current image.
  const handleThumbnailChange = async (file: File) => {
    const error = await validateUploadFile(
      file,
      IMAGE_SPECS.thumbnail,
      ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'],
      'a JPG, PNG, or WebP image',
      MAX_THUMBNAIL_SIZE,
    )
    if (error) {
      fileInputResetToken.current += 1
      setErrors((prev) => ({
        ...prev,
        thumbnail: error,
      }))
      return
    }

    try {
      const preview = await readFileAsDataURL(file)
      setValues((prev) => ({
        ...prev,
        thumbnailFile: file,
        thumbnailPreview: preview,
      }))
      setErrors((prev) => ({
        ...prev,
        thumbnail: undefined,
      }))
    } catch (error) {
      setErrors((prev) => ({
        ...prev,
        thumbnail: error instanceof Error ? error.message : 'Failed to process thumbnail.',
      }))
    }
  }

  const handleThumbnailRemove = () => {
    setValues((prev) => ({
      ...prev,
      thumbnailFile: null,
      thumbnailPreview: null,
    }))
    setErrors((prev) => ({
      ...prev,
      thumbnail: undefined,
    }))
    fileInputResetToken.current += 1
  }

  const bumpMediaInputResetToken = (field: MediaFieldKey) => {
    if (field === 'clientMockup') {
      clientMockupInputResetToken.current += 1
    } else if (field === 'brandingMockup') {
      brandingMockupInputResetToken.current += 1
    } else {
      brandingMockupSecondaryInputResetToken.current += 1
    }
  }

  // As with the thumbnail, `file` is always a real upload; removal goes through
  // handleMediaAssetRemove.
  const handleMediaAssetChange = async (field: MediaFieldKey, file: File) => {
    const error = await validateUploadFile(
      file,
      IMAGE_SPECS[field],
      MEDIA_UPLOAD_MIME_TYPES,
      MEDIA_UPLOAD_FORMATS_LABEL,
      MAX_MEDIA_ASSET_SIZE,
    )
    if (error) {
      bumpMediaInputResetToken(field)
      setErrors((prev) => ({
        ...prev,
        [field]: error,
      }))
      return
    }

    try {
      const preview = await readFileAsDataURL(file)
      setValues((prev) => {
        if (field === 'clientMockup') {
          return { ...prev, clientMockupFile: file, clientMockupPreview: preview }
        }
        if (field === 'brandingMockup') {
          return { ...prev, brandingMockupFile: file, brandingMockupPreview: preview }
        }
        return { ...prev, brandingMockupSecondaryFile: file, brandingMockupSecondaryPreview: preview }
      })
      setErrors((prev) => ({
        ...prev,
        [field]: undefined,
      }))
    } catch (error) {
      setErrors((prev) => ({
        ...prev,
        [field]: error instanceof Error ? error.message : `Failed to process ${IMAGE_SPECS[field].label.toLowerCase()}.`,
      }))
      bumpMediaInputResetToken(field)
    }
  }

  const handleMediaAssetRemove = (field: MediaFieldKey) => {
    setValues((prev) => {
      if (field === 'clientMockup') {
        return { ...prev, clientMockupFile: null, clientMockupPreview: null }
      }
      if (field === 'brandingMockup') {
        return { ...prev, brandingMockupFile: null, brandingMockupPreview: null }
      }
      return { ...prev, brandingMockupSecondaryFile: null, brandingMockupSecondaryPreview: null }
    })
    setErrors((prev) => ({
      ...prev,
      [field]: undefined,
    }))
    bumpMediaInputResetToken(field)
  }

  const validateDetailsStep = () => {
    const nextErrors: Partial<Record<FieldErrorKey, string>> = {}
    const trimmedTitle = values.title.trim()
    const trimmedYear = values.year.trim()
    const trimmedDescription = values.shortDescription.trim()

    if (!trimmedTitle) {
      nextErrors.title = 'Project title is required.'
    } else if (trimmedTitle.length < 3) {
      nextErrors.title = 'Project title must be at least 3 characters.'
    }

    if (!values.category) {
      nextErrors.category = 'Select a category.'
    }

    if (!trimmedYear) {
      nextErrors.year = 'Select a year.'
    }

    if (!trimmedDescription) {
      nextErrors.shortDescription = 'Short description is required.'
    }

    if (!values.keywords.length) {
      nextErrors.keywords = 'Select at least one keyword.'
    }

    if (!values.thumbnailPreview) {
      nextErrors.thumbnail = 'Upload a thumbnail image.'
    }

    return nextErrors
  }

  const validateOverviewStep = () => {
    const nextErrors: Partial<Record<FieldErrorKey, string>> = {}
    const trimmedOverview = values.overviewDescription.trim()
    const trimmedScope = values.scopeOfWork.trim()
    const trimmedIndustries = values.industries.trim()

    if (!trimmedOverview) {
      nextErrors.overviewDescription = 'Overview description is required.'
    }

    if (!trimmedScope) {
      nextErrors.scopeOfWork = 'Scope of work is required.'
    }

    if (!trimmedIndustries) {
      nextErrors.industries = 'Industries field is required.'
    }

    return nextErrors
  }

  const validateMediaStep = () => {
    const nextErrors: Partial<Record<FieldErrorKey, string>> = {}

    if (!values.clientMockupPreview) {
      nextErrors.clientMockup = 'Upload a client project mockup.'
    }

    if (!values.brandingMockupPreview) {
      nextErrors.brandingMockup = 'Upload a branding mockup.'
    }

    if (!values.brandingMockupSecondaryPreview) {
      nextErrors.brandingMockupSecondary = 'Upload a secondary branding mockup.'
    }

    const trimmedBadge = values.badgeName.trim()
    const trimmedBrandTitle = values.brandTitle.trim()
    const trimmedBrandDescription = values.brandDescription.trim()

    if (!trimmedBadge) {
      nextErrors.badgeName = 'Badge name is required.'
    }

    if (!trimmedBrandTitle) {
      nextErrors.brandTitle = 'Brand title is required.'
    }

    if (!trimmedBrandDescription) {
      nextErrors.brandDescription = 'Brand description is required.'
    }

    return nextErrors
  }

  const validateTestimonialStep = () => {
    const nextErrors: Partial<Record<FieldErrorKey, string>> = {}

    const trimmedFeedback = values.testimonialFeedback.trim()
    const trimmedClient = values.testimonialClientName.trim()
    const trimmedDesignation = values.testimonialDesignation.trim()

    if (!trimmedFeedback) {
      nextErrors.testimonialFeedback = 'Testimonial feedback is required.'
    }
    if (!trimmedClient) {
      nextErrors.testimonialClientName = 'Client name is required.'
    }
    if (!trimmedDesignation) {
      nextErrors.testimonialDesignation = 'Designation is required.'
    }

    if (!values.footerMockupPreview) {
      nextErrors.footerMockup = 'Upload a footer brand strip.'
    }

    return nextErrors
  }

  const validateMockupsStep = () => {
    const nextErrors: Partial<Record<FieldErrorKey, string>> = {}

    if (!values.landscapeMockupPreview) {
      nextErrors.landscapeMockup = 'Upload a landscape mockup.'
    }

    if (!values.websiteMockupPreview) {
      nextErrors.websiteMockup = 'Upload a website mockup.'
    }

    const trimmedUrl = values.websiteUrl.trim()
    const trimmedTitle = values.websiteTitle.trim()
    const trimmedDescription = values.websiteDescription.trim()

    if (!trimmedUrl) {
      nextErrors.websiteUrl = 'Website URL is required.'
    } else if (!normalizeWebsiteUrl(trimmedUrl)) {
      nextErrors.websiteUrl = 'Enter a valid website URL, e.g. https://example.com.'
    }

    if (!trimmedTitle) {
      nextErrors.websiteTitle = 'Website title is required.'
    }

    if (!trimmedDescription) {
      nextErrors.websiteDescription = 'Website description is required.'
    }

    return nextErrors
  }

  const isKeywordLimitReached = useMemo(
    () => values.keywords.length >= MAX_KEYWORDS,
    [values.keywords.length],
  )

  // A mockup counts as a fresh upload unless it is still the saved image — either its
  // original URL or the data URL the edit-mode preload swapped in for it.
  const isFreshMockup = (
    key: 'landscapeMockupPreview' | 'websiteMockupPreview' | 'footerMockupPreview',
    originalUrl: string | null | undefined,
  ) => {
    const preview = values[key]
    return preview !== originalUrl && preview !== preloadedPreviews.current[key]
  }

  // Re-validates already-loaded previews (data URLs or remote URLs) before advancing
  // a step or submitting. Catches off-spec images for newly selected files while
  // preserving pre-existing database assets in edit mode.
  const validatePreviews = async (
    pairs: Array<{
      key: FieldErrorKey
      preview: string | null
      spec: (typeof IMAGE_SPECS)[keyof typeof IMAGE_SPECS]
      isFreshUpload?: boolean
    }>,
  ): Promise<Partial<Record<FieldErrorKey, string>>> => {
    const result: Partial<Record<FieldErrorKey, string>> = {}
    await Promise.all(
      pairs.map(async ({ key, preview, spec, isFreshUpload }) => {
        if (!preview) return
        const enforceRatio = isFreshUpload ?? false
        const check = await validatePreviewDimensions(preview, spec, enforceRatio)
        if (!check.ok) {
          result[key] = check.error
        }
      }),
    )
    return result
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (isSubmitting) {
      return
    }

    setFormError(null)

    // Step 1 – basic details
    if (activeStepIndex === 0) {
      const detailsErrors = validateDetailsStep()
      const dimErrors = await validatePreviews([
        {
          key: 'thumbnail',
          preview: values.thumbnailPreview,
          spec: IMAGE_SPECS.thumbnail,
          isFreshUpload: Boolean(values.thumbnailFile),
        },
      ])
      const merged = { ...detailsErrors, ...dimErrors }

      if (
        merged.title ||
        merged.year ||
        merged.category ||
        merged.shortDescription ||
        merged.thumbnail ||
        merged.keywords
      ) {
        setErrors(merged)
        return
      }

      setErrors({})
      setActiveStepIndex(1)
      return
    }

    // Step 2 – overview
    if (activeStepIndex === 1) {
      const overviewErrors = validateOverviewStep()

      if (
        overviewErrors.overviewDescription ||
        overviewErrors.scopeOfWork ||
        overviewErrors.industries
      ) {
        setErrors(overviewErrors)
        return
      }

      setErrors({})
      setActiveStepIndex(2)
      return
    }

    // Step 3 – branding media
    if (activeStepIndex === 2) {
      const mediaErrors = validateMediaStep()
      const dimErrors = await validatePreviews([
        {
          key: 'clientMockup',
          preview: values.clientMockupPreview,
          spec: IMAGE_SPECS.clientMockup,
          isFreshUpload: Boolean(values.clientMockupFile),
        },
        {
          key: 'brandingMockup',
          preview: values.brandingMockupPreview,
          spec: IMAGE_SPECS.brandingMockup,
          isFreshUpload: Boolean(values.brandingMockupFile),
        },
        {
          key: 'brandingMockupSecondary',
          preview: values.brandingMockupSecondaryPreview,
          spec: IMAGE_SPECS.brandingMockupSecondary,
          isFreshUpload: Boolean(values.brandingMockupSecondaryFile),
        },
      ])
      const merged = { ...mediaErrors, ...dimErrors }

      if (
        merged.clientMockup ||
        merged.brandingMockup ||
        merged.brandingMockupSecondary ||
        merged.badgeName ||
        merged.brandTitle ||
        merged.brandDescription
      ) {
        setErrors(merged)
        return
      }

      setErrors({})
      setActiveStepIndex(3)
      return
    }

    // Step 4 – mockup uploads
    if (activeStepIndex === 3) {
      const mockupErrors = validateMockupsStep()
      const dimErrors = await validatePreviews([
        {
          key: 'landscapeMockup',
          preview: values.landscapeMockupPreview,
          spec: IMAGE_SPECS.landscapeMockup,
          isFreshUpload: isFreshMockup('landscapeMockupPreview', initialProject?.landscapeMockupUrl),
        },
        {
          key: 'websiteMockup',
          preview: values.websiteMockupPreview,
          spec: IMAGE_SPECS.websiteMockup,
          isFreshUpload: isFreshMockup('websiteMockupPreview', initialProject?.websiteMockupUrl),
        },
      ])
      const merged = { ...mockupErrors, ...dimErrors }

      if (
        merged.landscapeMockup ||
        merged.websiteMockup ||
        merged.websiteUrl ||
        merged.websiteTitle ||
        merged.websiteDescription
      ) {
        setErrors(merged)
        return
      }

      setErrors({})
      setActiveStepIndex(4)
      return
    }

    // Step 5 – testimonials & footer
    if (activeStepIndex === 4) {
      const testimonialErrors = validateTestimonialStep()
      const dimErrors = await validatePreviews([
        {
          key: 'footerMockup',
          preview: values.footerMockupPreview,
          spec: IMAGE_SPECS.footerMockup,
          isFreshUpload: isFreshMockup('footerMockupPreview', initialProject?.footerMockupUrl),
        },
      ])
      const merged = { ...testimonialErrors, ...dimErrors }

      if (
        merged.testimonialFeedback ||
        merged.testimonialClientName ||
        merged.testimonialDesignation ||
        merged.footerMockup
      ) {
        setErrors(merged)
        return
      }

      setErrors({})
      setActiveStepIndex(5)
      return
    }

    // Step 6 – submit: re-validate everything to guard against back-navigation edits.
    const dimErrors = await validatePreviews([
      {
        key: 'thumbnail',
        preview: values.thumbnailPreview,
        spec: IMAGE_SPECS.thumbnail,
        isFreshUpload: Boolean(values.thumbnailFile),
      },
      {
        key: 'clientMockup',
        preview: values.clientMockupPreview,
        spec: IMAGE_SPECS.clientMockup,
        isFreshUpload: Boolean(values.clientMockupFile),
      },
      {
        key: 'brandingMockup',
        preview: values.brandingMockupPreview,
        spec: IMAGE_SPECS.brandingMockup,
        isFreshUpload: Boolean(values.brandingMockupFile),
      },
      {
        key: 'brandingMockupSecondary',
        preview: values.brandingMockupSecondaryPreview,
        spec: IMAGE_SPECS.brandingMockupSecondary,
        isFreshUpload: Boolean(values.brandingMockupSecondaryFile),
      },
      {
        key: 'landscapeMockup',
        preview: values.landscapeMockupPreview,
        spec: IMAGE_SPECS.landscapeMockup,
        isFreshUpload: isFreshMockup('landscapeMockupPreview', initialProject?.landscapeMockupUrl),
      },
      {
        key: 'websiteMockup',
        preview: values.websiteMockupPreview,
        spec: IMAGE_SPECS.websiteMockup,
        isFreshUpload: isFreshMockup('websiteMockupPreview', initialProject?.websiteMockupUrl),
      },
      {
        key: 'footerMockup',
        preview: values.footerMockupPreview,
        spec: IMAGE_SPECS.footerMockup,
        isFreshUpload: isFreshMockup('footerMockupPreview', initialProject?.footerMockupUrl),
      },
    ])
    const allErrors: Partial<Record<FieldErrorKey, string>> = {
      ...validateDetailsStep(),
      ...validateOverviewStep(),
      ...validateMediaStep(),
      ...validateMockupsStep(),
      ...validateTestimonialStep(),
      ...dimErrors,
    }

    if (Object.values(allErrors).some(Boolean)) {
      // Take the user straight to the first step that has a problem, so the inline
      // field messages are visible instead of just a generic banner on the preview.
      const stepFields: FieldErrorKey[][] = [
        ['title', 'year', 'category', 'shortDescription', 'thumbnail', 'keywords'],
        ['overviewDescription', 'scopeOfWork', 'industries'],
        ['clientMockup', 'brandingMockup', 'brandingMockupSecondary', 'badgeName', 'brandTitle', 'brandDescription'],
        ['landscapeMockup', 'websiteMockup', 'websiteUrl', 'websiteTitle', 'websiteDescription'],
        ['testimonialFeedback', 'testimonialClientName', 'testimonialDesignation', 'footerMockup'],
      ]
      const firstInvalidStep = stepFields.findIndex((keys) => keys.some((key) => allErrors[key]))
      setErrors(allErrors)
      if (firstInvalidStep >= 0) setActiveStepIndex(firstInvalidStep)
      setFormError(
        Object.keys(dimErrors).length > 0
          ? 'One or more images do not meet the required dimensions. Please re-upload them.'
          : 'Some required fields are missing or invalid. Please fix them and continue.',
      )
      return
    }

    const trimmedOverview = values.overviewDescription.trim()
    const trimmedScope = values.scopeOfWork.trim()
    const trimmedIndustries = values.industries.trim()

    setErrors({})
    setSubmitting(true)

    try {
      const payload: ProjectDetailsStepPayload = {
        title: values.title.trim(),
        year: values.year.trim(),
        category: values.category as ProjectDetailsStepPayload['category'],
        shortDescription: values.shortDescription.trim(),
        overviewDescription: trimmedOverview,
        scopeOfWork: trimmedScope,
        industries: trimmedIndustries,
        keywords: values.keywords.slice(0, MAX_KEYWORDS),
        thumbnailDataUrl: values.thumbnailPreview ?? '',
        clientMockupDataUrl: values.clientMockupPreview ?? '',
        brandingMockupDataUrl: values.brandingMockupPreview ?? '',
        brandingMockupSecondaryDataUrl: values.brandingMockupSecondaryPreview ?? '',
        primaryColor: values.primaryColor,
        secondaryColor: values.secondaryColor,
        accentColor: values.accentColor,
        badgeName: values.badgeName.trim(),
        brandTitle: values.brandTitle.trim(),
        brandDescription: values.brandDescription.trim(),
        landscapeMockupDataUrl: values.landscapeMockupPreview ?? '',
        websiteMockupDataUrl: values.websiteMockupPreview ?? '',
        footerMockupDataUrl: values.footerMockupPreview ?? '',
        websiteUrl: normalizeWebsiteUrl(values.websiteUrl) ?? '',
        websiteTitle: values.websiteTitle.trim(),
        websiteDescription: values.websiteDescription.trim(),
        isWebsiteEnabled: values.isWebsiteEnabled,
        testimonialFeedback: values.testimonialFeedback.trim(),
        testimonialClientName: values.testimonialClientName.trim(),
        testimonialDesignation: values.testimonialDesignation.trim(),
      }

      await onSubmit(payload)
      onClose()
      setValues(buildInitialValues(null))
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to save changes.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      fullScreen
      className="overflow-hidden"
      overlayClassName="bg-black/40 dark:bg-black/70"
    >
      <div className="flex h-full flex-col overflow-hidden bg-white lg:flex-row">
        <aside className="hidden w-full max-w-[320px] flex-col border-b border-slate-200/60 bg-gradient-to-b from-white via-[#f6f8fb] to-[#edf1fb] px-8 py-10 text-slate-900 lg:flex lg:border-b-0 lg:border-r dark:border-slate-700 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 dark:text-slate-50">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-slate-500 dark:text-slate-400">
              {mode === 'create' ? 'New Project' : 'Edit Project'}
            </p>
            <h2 className="mt-3 text-3xl font-semibold">Project Builder</h2>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
              Follow the guided flow to capture story, visuals, and metadata for your portfolio entry.
            </p>
          </div>
          <ol className="mt-10 space-y-7">
            {steps.map((step, index) => {
              const isCurrent = index === activeStepIndex
              const isCompleted = index < activeStepIndex
              return (
                <li key={step.id} className="relative pl-10">
                  <span
                    className={[
                      'absolute left-0 top-0 inline-flex h-8 w-8 items-center justify-center rounded-full border text-sm font-semibold transition',
                      isCurrent
                        ? 'border-[#4f54e0] bg-[#eef0ff] text-[#4f54e0] shadow-[0_12px_30px_-25px_rgba(79,84,224,0.65)] dark:bg-[#4f54e0]/25'
                        : isCompleted
                          ? 'border-[#4f54e0]/50 bg-[#e1e4fc] text-[#4f54e0] dark:bg-[#4f54e0]/15'
                          : 'border-slate-200 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500',
                    ].join(' ')}
                  >
                    {index + 1}
                  </span>
                  {index < steps.length - 1 ? (
                    <span className="absolute left-3.5 top-8 bottom-[-28px] w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
                  ) : null}
                  <p className={`text-sm font-semibold ${isCurrent ? 'text-slate-900 dark:text-slate-50' : 'text-slate-600 dark:text-slate-300'}`}>{step.label}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{step.description}</p>
                </li>
              )
            })}
          </ol>
          <div className="mt-auto rounded-2xl border border-slate-200 bg-white/90 p-4 text-xs text-slate-600 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            <p className="font-semibold text-slate-900 dark:text-slate-50">Pro tip</p>
            <p className="mt-1">
              Keep copy concise and visuals under 2MB for a polished review experience.
            </p>
          </div>
        </aside>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col bg-white dark:bg-slate-950">
          <header className="border-b border-slate-200 px-5 py-5 sm:px-8 sm:py-6 dark:border-slate-800">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.3em] text-slate-400 dark:text-slate-500">
                    Step {activeStepIndex + 1} / {steps.length}
                  </p>
                  <h3 className="text-xl font-semibold text-slate-900 dark:text-slate-50 sm:text-2xl">
                    {steps[activeStepIndex]?.label}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                    {steps[activeStepIndex]?.description}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-400 transition hover:border-slate-400 hover:text-slate-700 dark:border-slate-700 dark:text-slate-500 dark:hover:border-slate-500 dark:hover:text-slate-100"
                  aria-label="Close project form"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.5}
                    className="h-5 w-5"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          </header>

          <div className="flex flex-1 min-h-0 flex-col overflow-y-auto px-5 py-6 sm:px-8 sm:py-8">
            {activeStepIndex === 0 ? (
              <ProjectDetailsStep
                values={values}
                errors={errors}
                keywordOptions={keywordOptions}
                isKeywordLimitReached={isKeywordLimitReached}
                fileInputResetKey={fileInputResetToken.current}
                onFieldChange={handleFieldChange}
                onKeywordsToggle={handleKeywordsToggle}
                onThumbnailChange={handleThumbnailChange}
                onThumbnailRemove={handleThumbnailRemove}
              />
            ) : null}

            {activeStepIndex === 1 ? (
              <ProjectOverviewStep values={values} errors={errors} onFieldChange={handleFieldChange} />
            ) : null}

            {activeStepIndex === 2 ? (
              <ProjectMediaStep
                values={values}
                errors={{
                  clientMockup: errors.clientMockup,
                  brandingMockup: errors.brandingMockup,
                  brandingMockupSecondary: errors.brandingMockupSecondary,
                  badgeName: errors.badgeName,
                  brandTitle: errors.brandTitle,
                  brandDescription: errors.brandDescription,
                }}
                fileInputResetKeys={{
                  clientMockup: clientMockupInputResetToken.current,
                  brandingMockup: brandingMockupInputResetToken.current,
                  brandingMockupSecondary: brandingMockupSecondaryInputResetToken.current,
                }}
                onAssetChange={handleMediaAssetChange}
                onAssetRemove={handleMediaAssetRemove}
                onColorChange={handleColorChange}
                onFieldChange={handleFieldChange}
              />
            ) : null}

            {activeStepIndex === 3 ? (
              <MockupUploadsStep
                values={values}
                onLandscapeMockupChange={handleLandscapeMockupChange}
                onWebsiteMockupChange={handleWebsiteMockupChange}
                onWebsiteFieldChange={handleFieldChange}
                onWebsiteVisibilityToggle={handleWebsiteVisibilityToggle}
                errors={{
                  landscapeMockup: errors.landscapeMockup,
                  websiteMockup: errors.websiteMockup,
                  websiteUrl: errors.websiteUrl,
                  websiteTitle: errors.websiteTitle,
                  websiteDescription: errors.websiteDescription,
                }}
              />
            ) : null}

            {activeStepIndex === 4 ? (
              <TestimonialFooterStep
                values={values}
                onFieldChange={handleFieldChange}
                onFooterMockupChange={handleFooterMockupChange}
                errors={{
                  testimonialFeedback: errors.testimonialFeedback,
                  testimonialClientName: errors.testimonialClientName,
                  testimonialDesignation: errors.testimonialDesignation,
                  footerMockup: errors.footerMockup,
                }}
              />
            ) : null}

            {activeStepIndex === 5 ? (
              <PreviewStep values={values} />
            ) : null}

            {formError ? (
              <p className="mt-6 rounded-2xl border border-error/40 bg-error/10 px-4 py-3 text-sm text-error">{formError}</p>
            ) : null}
          </div>

          <footer className="flex flex-col gap-3 border-t border-slate-200 bg-white px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8 dark:border-slate-800 dark:bg-slate-950">
            {activeStepIndex === 0 ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-slate-400 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-500 dark:hover:text-slate-50"
              >
                Cancel
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setFormError(null)
                  setActiveStepIndex((prev) => Math.max(0, prev - 1))
                }}
                className="inline-flex items-center justify-center rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-slate-400 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-500 dark:hover:text-slate-50"
              >
                Back
              </button>
            )}
            <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
              {activeStepIndex < steps.length - 1 ? (
                <button
                  type="submit"
                  className="inline-flex items-center justify-center rounded-2xl bg-[#4f54e0] px-6 py-3 text-sm font-semibold text-white shadow-[0_18px_32px_-20px_rgba(79,84,224,0.45)] transition hover:bg-[#4448c9]"
                >
                  Continue
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isSubmitting || isPreloadingImages}
                  className="inline-flex items-center justify-center rounded-2xl bg-[#111322] px-6 py-3 text-sm font-semibold text-white shadow-[0_18px_32px_-20px_rgba(15,17,33,0.45)] transition hover:bg-[#0c0e1b] disabled:cursor-not-allowed disabled:bg-[#111322]/60"
                >
                  {isPreloadingImages
                    ? 'Preparing images…'
                    : isSubmitting
                      ? 'Saving…'
                      : 'Save & Continue'}
                </button>
              )}
            </div>
          </footer>
        </form>
      </div>
    </Modal>
  )
}

export default ProjectFormModal
