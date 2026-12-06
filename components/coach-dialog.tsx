"use client"
import { useState, useEffect, useRef } from "react"
import { usePlayers } from "@/lib/players-context"
import { useTranslate } from "@/lib/language-context"
import { X, ShieldCheck, Camera, Upload } from "lucide-react"
import { Select } from "@/components/pickers"
import { useFileDrop, isImageFile } from "@/lib/use-file-drop"

export function CoachDialog({ open, onOpenChange, coach }: any) {
  const { tr } = useTranslate()
  const { addCoach, updateCoach } = usePlayers()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [formData, setFormData] = useState({ 
    name: "", 
    role: "HEAD COACH", 
    license: "UEFA PRO", 
    nationality: "TUNISIA",
    formation: "",
    image: ""
  })

  useEffect(() => {
    if (coach) setFormData({...coach})
    else setFormData({ name: "", role: "HEAD COACH", license: "UEFA PRO", nationality: "TUNISIA", formation: "", image: "" })
  }, [coach, open])

  const handleFile = (file: File) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      setFormData({ ...formData, image: reader.result as string })
    }
    reader.readAsDataURL(file)
  }
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) handleFile(file)
  }
  const photoDrop = useFileDrop(files => handleFile(files[0]), isImageFile)

  if (!open) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (coach?.id) updateCoach(formData)
    else addCoach(formData)
    onOpenChange(false)
  }

  return (
    <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4">
      <div className="bg-white rounded-[2.5rem] w-full max-w-lg p-10 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-zinc-50 -mr-16 -mt-16 rotate-45" />
        
        <button onClick={() => onOpenChange(false)} className="absolute top-6 right-6 text-zinc-400 hover:text-[#E30613] transition-colors">
          <X size={24} />
        </button>

        <h2 className="text-3xl font-[1000] italic uppercase tracking-tighter mb-2 leading-none">
          {coach ? tr.coach.edit : tr.coach.hire} <span className="text-[#E30613]">{tr.coach.staffWord}</span>
        </h2>
        <p className="text-[12px] font-black text-zinc-400 uppercase tracking-widest mb-8">{tr.coach.regSubtitle}</p>

        <form onSubmit={handleSubmit} className="space-y-4 relative">
          <div className="mb-6">
            <label className="text-[11px] font-black text-zinc-400 uppercase ml-2 mb-2 block">{tr.coach.staffPhoto}</label>
            <div className="flex gap-4 items-center">
              <div {...photoDrop.dropProps} className={`w-24 h-24 bg-zinc-100 rounded-3xl border-2 border-dashed flex items-center justify-center overflow-hidden transition-all ${photoDrop.isDragging ? 'border-[#f6c744] bg-[#f6c744]/10 scale-105' : 'border-zinc-200'}`}>
                {formData.image ? (
                  <img src={formData.image} className="w-full h-full object-cover" alt={tr.misc2.preview} />
                ) : (
                  <Camera className="text-[#f6c744]" size={28} />
                )}
              </div>
              <div className="flex-1">
                <button 
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full bg-zinc-50 border border-zinc-100 p-4 rounded-2xl font-black text-[12px] uppercase tracking-widest text-zinc-600 hover:bg-zinc-100 transition-all flex items-center justify-center gap-2"
                >
                  <Upload size={14} /> {tr.coach.selectPicture}
                </button>
                <input 
                  type="file" 
                  ref={fileInputRef}
                  className="hidden" 
                  accept="image/*"
                  onChange={handleFileChange} 
                />
              </div>
            </div>
          </div>

          <div>
            <label className="text-[11px] font-black text-zinc-400 uppercase ml-2 mb-1 block">{tr.coach.fullName}</label>
            <input 
              value={formData.name}
              placeholder={tr.coach.namePlaceholder} 
              className="w-full bg-zinc-50 border border-zinc-100 p-4 rounded-2xl font-bold text-xs uppercase outline-none focus:border-black transition-all" 
              onChange={e => setFormData({...formData, name: e.target.value})} 
              required 
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] font-black text-zinc-400 uppercase ml-2 mb-1 block">{tr.coach.role}</label>
              {/* value stays a fixed English constant (matches how roles are
                  stored/filtered elsewhere); only the visible label is translated */}
              <Select
                variant="soft" allowEmpty={false}
                value={formData.role}
                onChange={v => setFormData({...formData, role: v})}
                options={[
                  { value: "HEAD COACH", label: tr.coach.headCoach },
                  { value: "ASSISTANT COACH", label: tr.coach.assistantCoach },
                  { value: "ANALYST", label: tr.coach.analyst },
                  { value: "MENTAL PREPARATION COACH", label: tr.coach.mentalCoach },
                  { value: "GK COACH", label: tr.coach.gkCoach },
                  { value: "FITNESS COACH", label: tr.coach.fitnessCoach },
                ]}
              />
            </div>
            <div>
              <label className="text-[11px] font-black text-zinc-400 uppercase ml-2 mb-1 block">{tr.coach.nationality}</label>
              <input 
                value={formData.nationality}
                placeholder="TUNISIA" 
                className="w-full bg-zinc-50 border border-zinc-100 p-4 rounded-2xl font-bold text-xs uppercase outline-none focus:border-black transition-all" 
                onChange={e => setFormData({...formData, nationality: e.target.value})} 
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-black text-zinc-400 uppercase ml-2 mb-1 block">{tr.coach.licenseType}</label>
            <input 
              value={formData.license}
              placeholder={tr.coach.licensePlaceholder} 
              className="w-full bg-zinc-50 border border-zinc-100 p-4 rounded-2xl font-bold text-xs uppercase outline-none focus:border-black transition-all" 
              onChange={e => setFormData({...formData, license: e.target.value})} 
            />
          </div>

          <div>
            <label className="text-[11px] font-black text-zinc-400 uppercase ml-2 mb-1 block">{tr.coach.formation}</label>
            <div className="flex flex-wrap gap-1.5">
              {["4-3-3","3-4-3","4-2-3-1","3-5-2","4-4-2","4-3-2-1","4-1-4-1"].map(f => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFormData({...formData, formation: formData.formation === f ? "" : f})}
                  className={`px-3 py-2 rounded-xl text-[11px] font-black uppercase tracking-tight border transition-all ${
                    formData.formation === f 
                      ? "bg-[#E30613] border-[#E30613] text-white" 
                      : "bg-zinc-50 border-zinc-100 text-zinc-500 hover:border-black hover:text-black"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            {formData.formation && (
              <p className="text-[10px] font-black text-[#E30613] uppercase mt-1 ml-2">✓ {formData.formation} — {tr.coach.preferredSetup}</p>
            )}
          </div>

          <div>
            <label className="text-[11px] font-black text-zinc-400 uppercase ml-2 mb-1 block">{tr.coach.formation}</label>
            <div className="flex flex-wrap gap-1.5">
              {["4-3-3","4-4-2","4-2-3-1","3-5-2","3-4-3","4-1-4-1","4-3-2-1","5-3-2"].map(f => (
                <button
                  type="button"
                  key={f}
                  onClick={() => setFormData({...formData, formation: formData.formation === f ? "" : f})}
                  className={`px-3 py-2 rounded-xl text-[11px] font-black uppercase tracking-tight border transition-all ${
                    formData.formation === f
                      ? "bg-[#E30613] border-[#E30613] text-white"
                      : "bg-zinc-50 border-zinc-100 text-zinc-500 hover:border-black hover:text-black"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            {formData.formation && (
              <p className="text-[10px] font-black text-[#E30613] uppercase ml-2 mt-1.5">✓ {tr.coach.prefers} {formData.formation}</p>
            )}
          </div>

          <button type="submit" className="w-full bg-[#E30613] text-white py-5 rounded-2xl font-black text-[13px] uppercase tracking-tighter hover:brightness-110 transition-all flex items-center justify-center gap-2 shadow-xl">
            <ShieldCheck size={16} /> {tr.coach.confirmStaff}
          </button>
        </form>
      </div>
    </div>
  )
}