import { useEffect, useRef, useState } from 'react'
import { toBlob } from 'html-to-image'
import {
  BufferTarget,
  CanvasSource,
  getFirstEncodableVideoCodec,
  Output,
  Quality,
  WebMOutputFormat,
} from 'mediabunny'
import {
  CalendarDays,
  Check,
  ChevronDown,
  Clapperboard,
  Download,
  Flower2,
  Heart,
  Image,
  MapPin,
  Music2,
  Plus,
  Play,
  Sparkles,
  Trash2,
} from 'lucide-react'
import './App.css'

type InviteEvent = {
  title: string
  date: string
  time: string
  venue: string
}

type Invitation = {
  partnerOne: string
  partnerTwo: string
  weddingDate: string
  city: string
  events: InviteEvent[]
}

const initialInvitation: Invitation = {
  partnerOne: 'Vihaan',
  partnerTwo: 'Meera',
  weddingDate: '2027-02-21',
  city: 'Udaipur, Rajasthan',
  events: [
    { title: 'Mehendi', date: 'Fri, 19 February', time: '3:00 PM onwards', venue: 'The Garden Courtyard' },
    { title: 'Haldi', date: 'Sat, 20 February', time: '10:00 AM onwards', venue: 'The Poolside Lawns' },
    { title: 'Sangeet', date: 'Sat, 20 February', time: '7:00 PM onwards', venue: 'Sheesh Mahal' },
    { title: 'Wedding', date: 'Sun, 21 February', time: '4:00 PM onwards', venue: 'The Grand Ballroom' },
    { title: 'Reception', date: 'Sun, 21 February', time: '8:00 PM onwards', venue: 'The Lakeview Terrace' },
  ],
}

const invitationStorageKey = 'petal-paper-invitation'
const eventTypeSuggestions = ['Mehendi', 'Haldi', 'Sangeet', 'Wedding', 'Reception']

function readInvitation() {
  try {
    const stored = window.localStorage.getItem(invitationStorageKey)
    if (!stored) return initialInvitation
    const saved = JSON.parse(stored) as Partial<Invitation>
    const savedEvents = Array.isArray(saved.events) ? saved.events : []

    return {
      ...initialInvitation,
      ...saved,
      events: Array.isArray(saved.events)
        ? savedEvents.map((event, index) => ({
            ...(initialInvitation.events[index] ?? { title: '', date: '', time: '', venue: '' }),
            ...event,
          }))
        : initialInvitation.events,
    }
  } catch {
    return initialInvitation
  }
}

type FieldProps = {
  label: string
  value: string
  onChange: (value: string) => void
  type?: 'text' | 'date'
  list?: string
}

function Field({ label, value, onChange, type = 'text', list }: FieldProps) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type={type} list={list} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

function formatWeddingDate(value: string) {
  if (!value) return 'Your wedding date'
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`))
}

function App() {
  const [invitation, setInvitation] = useState(readInvitation)
  const [activeSection, setActiveSection] = useState<'couple' | 'events'>('couple')
  const [previewMode, setPreviewMode] = useState<'motion' | 'still'>('still')
  const [expandedEvent, setExpandedEvent] = useState(0)
  const [isExporting, setIsExporting] = useState(false)
  const [isExportingVideo, setIsExportingVideo] = useState(false)
  const [status, setStatus] = useState('')
  const invitationRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    window.localStorage.setItem(invitationStorageKey, JSON.stringify(invitation))
  }, [invitation])

  function updateInvitation<Key extends keyof Invitation>(key: Key, value: Invitation[Key]) {
    setInvitation((current) => ({ ...current, [key]: value }))
  }

  function updateEvent(index: number, key: keyof InviteEvent, value: string) {
    setInvitation((current) => ({
      ...current,
      events: current.events.map((event, eventIndex) =>
        eventIndex === index ? { ...event, [key]: value } : event,
      ),
    }))
  }

  function addEvent() {
    setInvitation((current) => ({
      ...current,
      events: [...current.events, { title: 'New celebration', date: '', time: '', venue: '' }],
    }))
    setExpandedEvent(invitation.events.length)
  }

  function removeEvent(index: number) {
    setInvitation((current) => ({
      ...current,
      events: current.events.filter((_, eventIndex) => eventIndex !== index),
    }))
    setExpandedEvent((current) => {
      if (invitation.events.length <= 1) return -1
      return current > index ? current - 1 : Math.min(current, invitation.events.length - 2)
    })
  }

  async function exportStillPage() {
    if (!invitationRef.current) return
    setIsExporting(true)
    setStatus('')

    try {
      const imageBlob = await toBlob(invitationRef.current, {
        cacheBust: true,
        pixelRatio: 3,
        backgroundColor: '#fffaf7',
      })
      if (!imageBlob) throw new Error('PNG rendering returned no image')
      const link = document.createElement('a')
      const coupleName = `${invitation.partnerOne}-${invitation.partnerTwo}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
      link.download = `${coupleName || 'wedding'}-invitation.png`
      const imageUrl = URL.createObjectURL(imageBlob)
      link.href = imageUrl
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(imageUrl), 1000)
      setStatus('Still page downloaded')
    } catch {
      setStatus('Could not export the page. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  async function exportVideo() {
    if (!invitationRef.current) return
    if (!('VideoEncoder' in window)) {
      setStatus('Video export is not supported in this browser.')
      return
    }

    setIsExportingVideo(true)
    setStatus('Rendering your invitation video…')
    let mediaOutput: Output | undefined

    try {
      setStatus('Drawing your invitation at 1080px…')
      await document.fonts.ready
      const poster = document.createElement('canvas')
      poster.width = 1080
      poster.height = 1560
      const posterContext = poster.getContext('2d')
      if (!posterContext) throw new Error('Canvas rendering is unavailable')

      const drawBloom = (centerX: number, centerY: number, radius: number, color: string) => {
        posterContext.save()
        posterContext.translate(centerX, centerY)
        posterContext.fillStyle = color
        for (let petal = 0; petal < 8; petal += 1) {
          posterContext.rotate(Math.PI / 4)
          posterContext.beginPath()
          posterContext.ellipse(0, -radius * 0.62, radius * 0.3, radius * 0.58, 0, 0, Math.PI * 2)
          posterContext.fill()
        }
        posterContext.fillStyle = '#d7a770'
        posterContext.beginPath()
        posterContext.arc(0, 0, radius * 0.19, 0, Math.PI * 2)
        posterContext.fill()
        posterContext.restore()
      }

      const drawSprig = (centerX: number, centerY: number, scale: number, flip: number) => {
        posterContext.save()
        posterContext.translate(centerX, centerY)
        posterContext.scale(scale * flip, scale)
        posterContext.strokeStyle = '#607b63'
        posterContext.lineWidth = 3
        posterContext.beginPath()
        posterContext.moveTo(0, 140)
        posterContext.bezierCurveTo(45, 80, -35, 38, 12, -42)
        posterContext.stroke()
        for (let leaf = 0; leaf < 5; leaf += 1) {
          const leafY = 108 - leaf * 27
          const leafSide = leaf % 2 === 0 ? -1 : 1
          posterContext.fillStyle = leaf % 2 === 0 ? '#758a6d' : '#9a9d77'
          posterContext.beginPath()
          posterContext.ellipse(leafSide * 17, leafY, 11, 25, leafSide * -0.75, 0, Math.PI * 2)
          posterContext.fill()
        }
        drawBloom(0, -48, 26, '#e9c6bb')
        drawBloom(34, 3, 18, '#f2d9c9')
        drawBloom(-28, 57, 15, '#d8b5a8')
        posterContext.restore()
      }

      const drawTrackedText = (text: string, centerX: number, baseline: number, tracking: number, color: string) => {
        posterContext.fillStyle = color
        const letters = [...text]
        const letterWidths = letters.map((letter) => posterContext.measureText(letter).width)
        const textWidth = letterWidths.reduce((total, width) => total + width, 0) + tracking * (letters.length - 1)
        let cursor = centerX - textWidth / 2
        letters.forEach((letter, index) => {
          posterContext.fillText(letter, cursor, baseline)
          cursor += letterWidths[index] + tracking
        })
      }

      posterContext.fillStyle = '#fffaf6'
      posterContext.fillRect(0, 0, poster.width, poster.height)
      const coverHeight = 410
      const coverImage = invitationRef.current.querySelector<HTMLImageElement>('.cover-photo')
      posterContext.save()
      posterContext.beginPath()
      posterContext.rect(0, 0, poster.width, coverHeight)
      posterContext.clip()
      if (coverImage?.complete && coverImage.naturalWidth > 0) {
        const imageScale = Math.max(poster.width / coverImage.naturalWidth, coverHeight / coverImage.naturalHeight)
        const cropWidth = poster.width / imageScale
        const cropHeight = coverHeight / imageScale
        posterContext.drawImage(
          coverImage,
          (coverImage.naturalWidth - cropWidth) / 2,
          (coverImage.naturalHeight - cropHeight) / 2,
          cropWidth,
          cropHeight,
          0,
          0,
          poster.width,
          coverHeight,
        )
      } else {
        const coverGradient = posterContext.createLinearGradient(0, 0, poster.width, coverHeight)
        coverGradient.addColorStop(0, '#d6b7a5')
        coverGradient.addColorStop(0.52, '#8a927c')
        coverGradient.addColorStop(1, '#a66f63')
        posterContext.fillStyle = coverGradient
        posterContext.fillRect(0, 0, poster.width, coverHeight)
      }
      const coverWash = posterContext.createLinearGradient(0, 0, 0, coverHeight)
      coverWash.addColorStop(0, 'rgba(36, 44, 37, 0.06)')
      coverWash.addColorStop(1, 'rgba(36, 44, 37, 0.42)')
      posterContext.fillStyle = coverWash
      posterContext.fillRect(0, 0, poster.width, coverHeight)
      posterContext.restore()

      drawSprig(90, 8, 1.15, 1)
      drawSprig(990, 5, 1.12, -1)
      posterContext.textAlign = 'center'
      posterContext.font = '600 19px "DM Sans", sans-serif'
      drawTrackedText('WITH JOY IN OUR HEARTS', poster.width / 2, 365, 4, '#fffaf4')

      posterContext.strokeStyle = '#e5d5c9'
      posterContext.lineWidth = 1
      posterContext.strokeRect(26, 26, poster.width - 52, poster.height - 52)
      posterContext.strokeStyle = '#f0e5dc'
      posterContext.strokeRect(36, 36, poster.width - 72, poster.height - 72)
      drawSprig(34, 1240, 0.8, 1)
      drawSprig(1046, 1240, 0.8, -1)

      posterContext.textAlign = 'center'
      posterContext.fillStyle = '#8b796e'
      posterContext.font = 'italic 31px "Cormorant Garamond", Georgia, serif'
      posterContext.fillText('Together with their families', poster.width / 2, 490)
      const coupleLabel = `${invitation.partnerOne || 'Partner one'}  &  ${invitation.partnerTwo || 'Partner two'}`
      const coupleFontSize = Math.min(91, 920 / Math.max(coupleLabel.length * 0.49, 1))
      posterContext.fillStyle = '#3b5142'
      posterContext.font = `500 ${coupleFontSize}px "Cormorant Garamond", Georgia, serif`
      posterContext.fillText(coupleLabel, poster.width / 2, 602, 950)

      posterContext.font = '600 21px "DM Sans", sans-serif'
      drawTrackedText(formatWeddingDate(invitation.weddingDate).toUpperCase(), poster.width / 2, 656, 2.2, '#8c5c50')
      posterContext.font = '400 22px "DM Sans", sans-serif'
      posterContext.fillStyle = '#77786b'
      posterContext.fillText(invitation.city || 'Your celebration city', poster.width / 2, 704)
      posterContext.strokeStyle = '#e4d3c7'
      posterContext.beginPath()
      posterContext.moveTo(115, 748)
      posterContext.lineTo(965, 748)
      posterContext.stroke()

      const eventCount = invitation.events.length
      const rowHeight = Math.min(108, 590 / Math.max(eventCount, 1))
      const eventStart = 785
      invitation.events.forEach((event, index) => {
        const centerY = eventStart + rowHeight * (index + 0.5)
        posterContext.fillStyle = '#455648'
        posterContext.font = `600 ${Math.max(16, Math.min(32, rowHeight * 0.3))}px "Cormorant Garamond", Georgia, serif`
        posterContext.fillText(event.title || `Celebration ${index + 1}`, poster.width / 2, centerY - 12)
        posterContext.fillStyle = '#8b766b'
        posterContext.font = `500 ${Math.max(11, Math.min(18, rowHeight * 0.16))}px "DM Sans", sans-serif`
        posterContext.fillText(`${event.date || 'Date to be announced'}  ·  ${event.time || 'Time to be announced'}`, poster.width / 2, centerY + 13, 930)
        posterContext.fillStyle = '#888277'
        posterContext.font = `400 ${Math.max(10, Math.min(15, rowHeight * 0.13))}px "DM Sans", sans-serif`
        posterContext.fillText(event.venue || 'Venue to be announced', poster.width / 2, centerY + 35, 930)
        if (index < eventCount - 1) {
          posterContext.fillStyle = '#c99b8d'
          posterContext.beginPath()
          posterContext.arc(poster.width / 2, centerY + rowHeight / 2, 3, 0, Math.PI * 2)
          posterContext.fill()
        }
      })

      posterContext.fillStyle = '#897b70'
      posterContext.font = '600 13px "DM Sans", sans-serif'
      drawTrackedText("WE CAN'T WAIT TO CELEBRATE WITH YOU", poster.width / 2, 1496, 2.2, '#897b70')
      drawBloom(poster.width / 2, 1520, 13, '#d8b5a8')

      const canvas = document.createElement('canvas')
      canvas.width = poster.width
      canvas.height = poster.height
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Canvas rendering is unavailable')

      const durationSeconds = 15
      const frameRate = 30
      const frameCount = durationSeconds * frameRate
      const drawSceneBloom = (centerX: number, centerY: number, radius: number, color: string) => {
        context.save()
        context.translate(centerX, centerY)
        context.fillStyle = color
        for (let petal = 0; petal < 8; petal += 1) {
          context.rotate(Math.PI / 4)
          context.beginPath()
          context.ellipse(0, -radius * 0.62, radius * 0.3, radius * 0.58, 0, 0, Math.PI * 2)
          context.fill()
        }
        context.fillStyle = '#d7a770'
        context.beginPath()
        context.arc(0, 0, radius * 0.19, 0, Math.PI * 2)
        context.fill()
        context.restore()
      }

      const drawGardenScene = (isClosing: boolean, sceneProgress: number) => {
        const gardenWash = context.createLinearGradient(0, 0, canvas.width, canvas.height)
        gardenWash.addColorStop(0, '#f4deda')
        gardenWash.addColorStop(0.48, '#f8f3e8')
        gardenWash.addColorStop(1, '#dce6d6')
        context.fillStyle = gardenWash
        context.fillRect(0, 0, canvas.width, canvas.height)

        const sunGlow = context.createRadialGradient(540, 610, 30, 540, 650, 650)
        sunGlow.addColorStop(0, 'rgba(255, 255, 245, 0.92)')
        sunGlow.addColorStop(1, 'rgba(255, 255, 245, 0)')
        context.fillStyle = sunGlow
        context.fillRect(0, 0, canvas.width, canvas.height)

        context.save()
        context.beginPath()
        context.moveTo(112, 1375)
        context.lineTo(112, 640)
        context.bezierCurveTo(112, 270, 968, 270, 968, 640)
        context.lineTo(968, 1375)
        context.strokeStyle = 'rgba(172, 112, 113, 0.48)'
        context.lineWidth = 34
        context.stroke()
        context.beginPath()
        context.moveTo(152, 1375)
        context.lineTo(152, 644)
        context.bezierCurveTo(152, 320, 928, 320, 928, 644)
        context.lineTo(928, 1375)
        context.strokeStyle = 'rgba(255, 250, 243, 0.82)'
        context.lineWidth = 4
        context.stroke()

        context.beginPath()
        context.moveTo(112, 640)
        context.bezierCurveTo(265, 770, 350, 620, 540, 660)
        context.bezierCurveTo(730, 620, 815, 770, 968, 640)
        context.lineTo(968, 450)
        context.bezierCurveTo(785, 540, 710, 442, 540, 488)
        context.bezierCurveTo(370, 442, 295, 540, 112, 450)
        context.closePath()
        context.fillStyle = 'rgba(207, 151, 151, 0.68)'
        context.fill()
        context.restore()

        for (let bloom = 0; bloom < 7; bloom += 1) {
          const height = 560 + bloom * 112
          const size = 27 - bloom * 1.5
          drawSceneBloom(118 + (bloom % 2) * 35, height, size, bloom % 2 ? '#f0d7cc' : '#dbb1b2')
          drawSceneBloom(962 - (bloom % 2) * 35, height + 42, size, bloom % 2 ? '#e5c4bc' : '#f3ddd0')
        }

        context.fillStyle = 'rgba(237, 228, 211, 0.94)'
        context.beginPath()
        context.ellipse(540, 1320, 300, 58, 0, 0, Math.PI * 2)
        context.fill()
        context.fillStyle = 'rgba(210, 192, 166, 0.78)'
        context.fillRect(385, 1320, 310, 48)
        context.fillStyle = 'rgba(250, 245, 232, 0.9)'
        context.fillRect(414, 1368, 252, 22)

        for (let petal = 0; petal < 12; petal += 1) {
          const drift = (petal * 83 + sceneProgress * 38) % 760
          const x = 170 + (petal * 67) % 740 + Math.sin(sceneProgress * Math.PI * 2 + petal) * 14
          const y = 320 + drift
          context.save()
          context.translate(x, y)
          context.rotate(sceneProgress * Math.PI + petal)
          context.fillStyle = petal % 2 ? 'rgba(219, 167, 162, 0.65)' : 'rgba(246, 221, 204, 0.8)'
          context.beginPath()
          context.ellipse(0, 0, 5, 11, 0, 0, Math.PI * 2)
          context.fill()
          context.restore()
        }

        const title = isClosing ? 'A day made brighter by you' : 'A garden celebration'
        const sceneFade = Math.min(1, sceneProgress * 7, (1 - sceneProgress) * 7)
        context.textAlign = 'center'
        context.globalAlpha = sceneFade
        context.fillStyle = '#fffdf8'
        context.shadowColor = 'rgba(75, 65, 57, 0.38)'
        context.shadowBlur = 18
        context.font = 'italic 43px "Cormorant Garamond", Georgia, serif'
        context.fillText(title, canvas.width / 2, 1010)
        context.shadowBlur = 0
        context.font = '500 83px "Cormorant Garamond", Georgia, serif'
        const names = `${invitation.partnerOne || 'Partner one'}  &  ${invitation.partnerTwo || 'Partner two'}`
        context.fillText(names, canvas.width / 2, 1100, 920)
        context.font = '600 19px "DM Sans", sans-serif'
        drawTrackedText(formatWeddingDate(invitation.weddingDate).toUpperCase(), canvas.width / 2, 1150, 3, '#fffdf8')
        context.font = '400 20px "DM Sans", sans-serif'
        context.fillText(isClosing ? 'We look forward to celebrating with you' : invitation.city || 'Your celebration city', canvas.width / 2, 1200, 920)
        context.globalAlpha = 1
      }

      const drawFrame = (progress: number) => {
        if (progress < 0.23) {
          drawGardenScene(false, progress / 0.23)
          return
        }

        if (progress > 0.78) {
          drawGardenScene(true, (progress - 0.78) / 0.22)
          return
        }

        const sceneProgress = (progress - 0.23) / 0.55
        const zoom = 1.015 + sceneProgress * 0.035
        const drift = Math.sin(sceneProgress * Math.PI) * 11
        const frameWidth = canvas.width * zoom
        const frameHeight = canvas.height * zoom
        context.fillStyle = '#fffaf6'
        context.fillRect(0, 0, canvas.width, canvas.height)
        context.drawImage(
          poster,
          (canvas.width - frameWidth) / 2 + drift,
          (canvas.height - frameHeight) / 2,
          frameWidth,
          frameHeight,
        )
      }

      drawFrame(0)
      const format = new WebMOutputFormat()
      const codec = await getFirstEncodableVideoCodec(format.getSupportedVideoCodecs(), {
        width: canvas.width,
        height: canvas.height,
      })
      if (!codec) throw new Error('This browser cannot encode a supported WebM video codec')

      const target = new BufferTarget()
      mediaOutput = new Output({ format, target })
      const videoSource = new CanvasSource(canvas, {
        codec,
        quality: new Quality({ bitrate: 10_000_000 }),
      })
      mediaOutput.addVideoTrack(videoSource, { frameRate })
      await mediaOutput.start()
      for (let frame = 0; frame < frameCount; frame += 1) {
        drawFrame(frame / (frameCount - 1))
        await videoSource.add(frame / frameRate, 1 / frameRate, {
          keyFrame: frame % frameRate === 0,
        })
        if (frame % frameRate === 0) {
          setStatus(`Encoding invitation video… ${Math.round((frame / frameCount) * 100)}%`)
        }
      }
      videoSource.close()
      await mediaOutput.finalize()
      const videoBuffer = target.buffer
      if (!videoBuffer) throw new Error('Video encoder returned no output')
      const videoBlob = new Blob([videoBuffer], { type: format.mimeType })

      const link = document.createElement('a')
      const coupleName = `${invitation.partnerOne}-${invitation.partnerTwo}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
      const videoUrl = URL.createObjectURL(videoBlob)
      link.href = videoUrl
      link.download = `${coupleName || 'wedding'}-invitation.webm`
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(videoUrl), 60_000)
      setStatus(`High-resolution video downloaded (${(videoBlob.size / 1_048_576).toFixed(1)} MB)`)
    } catch {
      setStatus('Could not render the video. Please try again.')
    } finally {
      if (mediaOutput && mediaOutput.state !== 'finalized' && mediaOutput.state !== 'canceled') {
        await mediaOutput.cancel().catch(() => undefined)
      }
      setIsExportingVideo(false)
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Invite Atelier home">
          <span className="brand-mark"><Flower2 size={20} strokeWidth={1.7} /></span>
          <span>petal<span className="brand-light"> &amp; paper</span></span>
        </a>
        <nav className="workflow" aria-label="Invitation workflow">
          <span className="workflow-step is-done"><span className="step-mark"><Check size={13} /></span>Template</span>
          <span className="workflow-line" />
          <span className="workflow-step is-current"><span className="step-mark">02</span>Details</span>
          <span className="workflow-line" />
          <span className="workflow-step"><span className="step-mark">03</span>Preview &amp; export</span>
        </nav>
        <div className="top-actions">
          <span className="saved-state"><span />Saved</span>
          <button className="export-button video-export-button" type="button" onClick={exportVideo} disabled={isExportingVideo || isExporting}>
            <Clapperboard size={16} />
            {isExportingVideo ? 'Rendering…' : 'Download video'}
          </button>
          <button className="export-button still-export-button" type="button" onClick={exportStillPage} disabled={isExporting || isExportingVideo}>
            <Download size={16} />
            {isExporting ? 'Preparing…' : 'Download still'}
          </button>
        </div>
      </header>

      <main id="top" className="studio">
        <aside className="editor-panel" aria-label="Invitation details editor">
          <div className="editor-heading">
            <div className="eyebrow"><Sparkles size={13} /> YOUR INVITATION</div>
            <h1>Make it yours</h1>
            <p>IM293 <span className="heading-dot">·</span> Pastel floral wedding</p>
          </div>

          <div className="editor-tabs" role="tablist" aria-label="Edit invitation">
            <button
              className={activeSection === 'couple' ? 'editor-tab active' : 'editor-tab'}
              type="button"
              role="tab"
              aria-selected={activeSection === 'couple'}
              onClick={() => setActiveSection('couple')}
            >
              <Heart size={15} /> Couple
            </button>
            <button
              className={activeSection === 'events' ? 'editor-tab active' : 'editor-tab'}
              type="button"
              role="tab"
              aria-selected={activeSection === 'events'}
              onClick={() => setActiveSection('events')}
            >
              <CalendarDays size={15} /> Celebrations <span className="tab-count">{invitation.events.length}</span>
            </button>
          </div>

          <div className="editor-content">
            {activeSection === 'couple' ? (
              <section className="form-section" aria-label="Couple details">
                <div className="section-title-row">
                  <div><h2>The happy couple</h2><p>The names everyone will remember.</p></div>
                  <Heart size={17} className="section-icon" />
                </div>
                <div className="field-pair">
                  <Field label="Partner one" value={invitation.partnerOne} onChange={(value) => updateInvitation('partnerOne', value)} />
                  <Field label="Partner two" value={invitation.partnerTwo} onChange={(value) => updateInvitation('partnerTwo', value)} />
                </div>
                <Field label="Wedding date" type="date" value={invitation.weddingDate} onChange={(value) => updateInvitation('weddingDate', value)} />
                <Field label="City &amp; region" value={invitation.city} onChange={(value) => updateInvitation('city', value)} />

                <div className="editor-divider" />
                <div className="section-title-row small-gap">
                  <div><h2>Celebration schedule</h2><p>{invitation.events.length} celebrations in your invitation.</p></div>
                  <button className="text-action" type="button" onClick={() => setActiveSection('events')}>Edit <span aria-hidden="true">↗</span></button>
                </div>
                <div className="mini-event-list">
                  {invitation.events.map((event, index) => (
                    <button className="mini-event" type="button" key={`${event.title}-${index}`} onClick={() => { setActiveSection('events'); setExpandedEvent(index) }}>
                      <span className="mini-event-number">0{index + 1}</span>
                      <span className="mini-event-title">{event.title}</span>
                      <span className="mini-event-date">{event.date.split(', ').at(-1)}</span>
                    </button>
                  ))}
                </div>
              </section>
            ) : (
              <section className="form-section event-editor" aria-label="Celebration details">
                <div className="section-title-row">
                  <div><h2>Your celebrations</h2><p>Set the scene for each gathering.</p></div>
                  <Music2 size={18} className="section-icon" />
                </div>
                <datalist id="event-type-suggestions">
                  {eventTypeSuggestions.map((eventType) => <option value={eventType} key={eventType} />)}
                </datalist>
                <div className="event-accordions">
                  {invitation.events.map((event, index) => (
                    <div className={expandedEvent === index ? 'event-accordion open' : 'event-accordion'} key={`${event.title}-${index}`}>
                      <button className="event-accordion-trigger" type="button" aria-expanded={expandedEvent === index} onClick={() => setExpandedEvent(expandedEvent === index ? -1 : index)}>
                        <span className="event-index">0{index + 1}</span>
                        <span className="event-trigger-title">{event.title || `Celebration ${index + 1}`}</span>
                        <ChevronDown size={16} />
                      </button>
                      <button className="remove-event" type="button" aria-label={`Remove ${event.title || `celebration ${index + 1}`}`} onClick={() => removeEvent(index)}>
                        <Trash2 size={14} />
                      </button>
                      {expandedEvent === index && (
                        <div className="event-fields">
                          <Field label="Celebration type" list="event-type-suggestions" value={event.title} onChange={(value) => updateEvent(index, 'title', value)} />
                          <Field label="Date" value={event.date} onChange={(value) => updateEvent(index, 'date', value)} />
                          <Field label="Time" value={event.time} onChange={(value) => updateEvent(index, 'time', value)} />
                          <Field label="Venue" value={event.venue} onChange={(value) => updateEvent(index, 'venue', value)} />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <button className="add-event-button" type="button" onClick={addEvent}><Plus size={15} /> Add celebration</button>
                <button className="back-to-couple" type="button" onClick={() => setActiveSection('couple')}>Back to couple details</button>
              </section>
            )}
          </div>
          <div className="editor-footer">
            <span className="secure-note"><Check size={13} /> Changes saved automatically</span>
            <button className="text-action" type="button" onClick={() => { setInvitation(initialInvitation); setStatus('Details restored to the sample invitation') }}>Reset</button>
          </div>
        </aside>

        <section className="preview-area" aria-label="Live invitation preview">
          <div className="preview-toolbar">
            <div className="preview-title">
              {previewMode === 'motion' ? <Play size={14} /> : <Image size={16} />}
              <span>{previewMode === 'motion' ? 'Motion preview' : 'Still page'}</span>
              <span className="live-dot" />
              <span className="live-label">LIVE</span>
            </div>
            <div className="preview-toolbar-actions">
              <div className="mode-toggle" role="group" aria-label="Preview mode">
                <button className={previewMode === 'motion' ? 'mode-button active' : 'mode-button'} type="button" aria-pressed={previewMode === 'motion'} onClick={() => setPreviewMode('motion')}><Play size={12} />Motion</button>
                <button className={previewMode === 'still' ? 'mode-button active' : 'mode-button'} type="button" aria-pressed={previewMode === 'still'} onClick={() => setPreviewMode('still')}><Image size={12} />Still</button>
              </div>
              <div className="preview-tools"><span className="format-label">PORTRAIT <i /> 4:5</span><span className="tool-divider" /><span className="zoom-label">100%</span></div>
            </div>
          </div>

          <div className="preview-stage">
            <div className={previewMode === 'motion' ? 'invitation-paper motion-active' : 'invitation-paper'} ref={invitationRef}>
              <div className="paper-border" aria-hidden="true" />
              <div className="paper-cover">
                <img
                  className="cover-photo"
                  src="https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1100&q=85"
                  alt="Romantic garden wedding setting"
                  crossOrigin="anonymous"
                />
                <div className="cover-wash" />
                <span className="cover-kicker">WITH JOY IN OUR HEARTS</span>
                <div className="cover-flower flower-left"><Flower2 size={36} strokeWidth={0.9} /></div>
                <div className="cover-flower flower-right"><Flower2 size={28} strokeWidth={0.9} /></div>
              </div>
              <div className="paper-content">
                <span className="invite-intro">Together with their families</span>
                <h2 className="couple-names"><span>{invitation.partnerOne || 'Partner one'}</span><em>&amp;</em><span>{invitation.partnerTwo || 'Partner two'}</span></h2>
                <div className="paper-date"><span />{formatWeddingDate(invitation.weddingDate)}<span /></div>
                <div className="paper-location"><MapPin size={11} strokeWidth={1.7} />{invitation.city || 'Your celebration city'}</div>
                <div className="ornament-divider"><i /><Flower2 size={14} strokeWidth={1.2} /><i /></div>
                <div className="paper-events">
                  {invitation.events.map((event, index) => (
                    <div className="paper-event" key={`${event.title}-${index}`}>
                      <div className="paper-event-copy">
                        <span className="paper-event-name">{event.title || `Celebration ${index + 1}`}</span>
                        <span className="paper-event-meta">{event.date} <b>·</b> {event.time}</span>
                        <span className="paper-event-venue">{event.venue}</span>
                      </div>
                      {index < invitation.events.length - 1 && <span className="paper-event-stem" />}
                    </div>
                  ))}
                </div>
                <div className="paper-closing"><span>WE CAN'T WAIT TO CELEBRATE WITH YOU</span><Heart size={12} fill="currentColor" strokeWidth={1} /></div>
              </div>
              <div className="paper-bottom-flower" aria-hidden="true"><Flower2 size={24} strokeWidth={0.9} /></div>
            </div>
          </div>

          <div className="preview-caption"><span>Pastel floral wedding</span><span>Changes appear in your invitation as you type</span></div>
        </section>
      </main>
      <div className="status-message" role="status" aria-live="polite">{status}</div>
    </div>
  )
}

export default App
