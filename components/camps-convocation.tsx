"use client"
// Camps / training-sessions manager matching the "Séances d'entraînement" designs.
// A camp/session = name, dates, place, squad + a `program` of training sessions.
import React, { useMemo, useState } from "react"
import { ChevronLeft, Plus, Search, Calendar, MapPin, Users, Download, Copy, Pencil, Trash2, Check, X, ChevronDown, FileText, Upload, Clock, Play, Edit2, File, Target, Activity, ShieldCheck, ArrowRight, Briefcase, Star } from "lucide-react"
import ThemeToggle from "@/components/theme-toggle"
import { DatePicker } from "@/components/pickers"
import { authHeaders } from "@/lib/auth-headers"
import { openStored } from "@/components/stored-file"
import { useTranslate } from "@/lib/language-context"
import { clashingCamps } from "@/lib/clash"
import { buildConvocationPdf, groupPlayers, toConvLang } from "@/lib/convocation"

type Stage = {
  id?: number; name: string; location: string; country: string; state: string; hotel: string
  arrivalDate: string; departureDate: string; startDate: string; endDate: string; teamCategory: string
  program: any[]; players: number[]; staff: number[]; staffRoles: { memberId: number; role: string }[]
  reportUrl: string; reportName: string; reports?: any[]; images: string[]; createdByUsername?: string
}

type Session = {
  id: number; date: string; time: string; title: string; description: string; pdfUrl: string; pdfName: string; pdfs?: { url: string; name: string }[]
  endTime?: string; place?: string; category?: string; intensity?: string; objectives?: string; material?: string; notes?: string; rating?: number
  flow?: { time: string; label: string }[]
}

type Props = {
  open: boolean
  onClose: () => void
  stages: Stage[]
  members: any[]
  teamCat: string | null
  canManage: boolean
  onSave: (stage: Stage) => Promise<boolean> | boolean
  onDelete?: (id: number) => Promise<boolean> | boolean
  onRefresh?: () => void
  user?: { username?: string } | null
}

const S: Record<string, Record<string, string>> = {
  en: {
    title: "Camps", newCamp: "New camp", search: "Search a camp or place", none: "No camps yet", noneHint: "Add the first camp: a name, dates and the squad is enough.",
    live: "Live now", upcoming: "Upcoming", done: "Finished", inDays: "In {n} days", tomorrow: "Tomorrow", dayOf: "Day {a} of {b}",
    players: "players", name: "Camp name", place: "City", country: "Country", start: "Start", end: "End", squad: "Squad",
    searchPlayers: "Search a player", selected: "{n} selected", all: "Select all", clear: "Clear", more: "More details", hotel: "Hotel",
    arrival: "Arrival", departure: "Departure", save: "Save camp", saving: "Saving…", cancel: "Cancel", edit: "Edit", del: "Delete",
    pdf: "Download call-up sheet", copy: "Copy message", copied: "Copied", back: "Back", needName: "Give the camp a name", needDates: "Choose the start date", saved: "Camp saved",
    clashWarn: "{name} is already in {camps} on these dates", confirmDel: "Delete this camp? This cannot be undone.", yes: "Yes, delete", noSquad: "No players called up yet",
    pdfFail: "Could not create the PDF", kept: "Program, reports and photos of this camp are kept.", dateTo: "to",
    tabPlayers: "Players", tabStaff: "Staff", tabSessions: "Training sessions",
    empty: "No details added yet",
    categoryTactical: "Tactical", categoryTechnical: "Technical", categoryPhysical: "Physical", categoryTransition: "Transition", categorySetPiece: "Set piece",
    intensityLow: "Low", intensityModerate: "Moderate", intensityHigh: "High",
    pdfUploadFailed: "PDF upload failed",
    addSession: "Add training session", editSession: "Edit session", delSession: "Delete session",
    sessTitle: "Title", sessDate: "Date", sessTime: "Time", sessDescription: "Description", sessPdf: "PDF report",
    noSessions: "No training sessions yet", saveSession: "Save session", cancelSession: "Cancel",
    uploadPdf: "Upload PDF", removePdf: "Remove PDF",
    descHeading: "Session description", descLabel: "Describe the session content and objectives...",
    objHeading: "Pedagogical objectives", objLabel: "E.g. Improve ball circulation and recover the ball...",
    flowHeading: "Session flow", flowTime: "min", added: "Session added", updated: "Session updated",
    infoHeading: "General information", infoTitle: "Session title", infoTitlePh: "Ex. Conservation & transitions",
    infoDate: "Date", infoPlace: "Place", infoPeriod: "Stage period", infoStart: "Start time", infoEnd: "End time",
    infoCategory: "Category", infoIntensity: "Intensity",
    docsHeading: "PDF documents", docsSub: "Attach the session file: exercises, diagrams or preparation sheet.",
    docsDrop: "Attach your document here", docsBtn: "Add a PDF", docsAccepted: "Accepted format: PDF", docsNone: "No document added yet",
    practHeading: "In practice", practCategory: "Category", practIntensity: "Intensity", practPlace: "Place", practMaterial: "Material",
    flowAdd: "Add step", flowRowLabel: "Step", flowRowLabelPh: "E.g. Warm-up", flowRowTimePh: "10:00",
    editSess: "Edit session", addSess: "Add session", saveSess: "Save session", cancelSess: "Cancel",
  },
  fr: {
    title: "Rassemblements", newCamp: "Nouveau rassemblement", search: "Rechercher un rassemblement ou un lieu", none: "Aucun rassemblement", noneHint: "Ajoutez le premier : un nom, des dates et la liste suffisent.",
    live: "En cours", upcoming: "À venir", done: "Terminé", inDays: "Dans {n} jours", tomorrow: "Demain", dayOf: "Jour {a} sur {b}",
    players: "joueuses", name: "Nom du rassemblement", place: "Ville", country: "Pays", start: "Début", end: "Fin", squad: "Effectif",
    searchPlayers: "Rechercher une joueuse", selected: "{n} sélectionnées", all: "Tout sélectionner", clear: "Vider", more: "Plus de détails", hotel: "Hôtel",
    arrival: "Arrivée", departure: "Départ", save: "Enregistrer", saving: "Enregistrement…", cancel: "Annuler", edit: "Modifier", del: "Supprimer",
    pdf: "Télécharger la convocation", copy: "Copier le message", copied: "Copié", back: "Retour", needName: "Donnez un nom au rassemblement", needDates: "Choisissez la date de début", saved: "Rassemblement enregistré",
    clashWarn: "{name} est déjà dans {camps} à ces dates", confirmDel: "Supprimer ce rassemblement ? Action irréversible.", yes: "Oui, supprimer", noSquad: "Aucune joueuse convoquée",
    pdfFail: "Impossible de créer le PDF", kept: "Le programme, les rapports et les photos de ce rassemblement sont conservés.", dateTo: "au",
    tabPlayers: "Joueuses", tabStaff: "Staff", tabSessions: "Séances d'entraînement",
    empty: "Aucun détail ajouté",
    categoryTactical: "Tactique", categoryTechnical: "Technique", categoryPhysical: "Physique", categoryTransition: "Transition", categorySetPiece: "Coup de pied arrêté",
    intensityLow: "Faible", intensityModerate: "Modérée", intensityHigh: "Élevée",
    pdfUploadFailed: "Échec de l'importation du PDF",
    addSession: "Ajouter une séance", editSession: "Modifier la séance", delSession: "Supprimer la séance",
    sessTitle: "Titre", sessDate: "Date", sessTime: "Heure", sessDescription: "Description", sessPdf: "Compte-rendu PDF",
    noSessions: "Aucune séance d'entraînement", saveSession: "Enregistrer", cancelSession: "Annuler",
    uploadPdf: "Importer le PDF", removePdf: "Retirer le PDF",
    descHeading: "Description de la séance", descLabel: "Présentez le thème, le contenu et les consignes de votre séance...",
    objHeading: "Objectifs pédagogiques", objLabel: "Ex. Améliorer la circulation du ballon et réagir à la perte...",
    flowHeading: "Déroulement de la séance", flowTime: "min", added: "Séance ajoutée", updated: "Séance modifiée",
    infoHeading: "Informations générales", infoTitle: "Titre de la séance", infoTitlePh: "Ex. Conservation & transitions",
    infoDate: "Date", infoPlace: "Lieu", infoPeriod: "Période de stage", infoStart: "Heure de début", infoEnd: "Heure de fin",
    infoCategory: "Catégorie", infoIntensity: "Intensité",
    docsHeading: "Documents PDF", docsSub: "Ajoutez le support de cette séance : exercices, schémas ou fiche de préparation.",
    docsDrop: "Déposez votre document ici", docsBtn: "Ajouter un PDF", docsAccepted: "Format accepté : PDF", docsNone: "Aucun document ajouté",
    practHeading: "En pratique", practCategory: "Catégorie", practIntensity: "Intensité", practPlace: "Lieu", practMaterial: "Matériel",
    flowAdd: "Ajouter une étape", flowRowLabel: "Étape", flowRowLabelPh: "Ex. Échauffement", flowRowTimePh: "10h00",
    editSess: "Modifier la séance", addSess: "Ajouter une séance", saveSess: "Enregistrer", cancelSess: "Annuler",
  },
  ar: {
    title: "التجمعات", newCamp: "تجمع جديد", search: "ابحث عن تجمع أو مكان", none: "لا توجد تجمعات", noneHint: "أضف أول تجمع: يكفي الاسم والتواريخ والقائمة.",
    live: "جارٍ الآن", upcoming: "قادم", done: "انتهى", inDays: "بعد {n} أيام", tomorrow: "غدًا", dayOf: "اليوم {a} من {b}",
    players: "لاعبة", name: "اسم التجمع", place: "المدينة", country: "البلد", start: "البداية", end: "النهاية", squad: "التشكيلة",
    searchPlayers: "ابحث عن لاعبة", selected: "تم اختيار {n}", all: "تحديد الكل", clear: "مسح", more: "مزيد من التفاصيل", hotel: "الفندق",
    arrival: "الوصول", departure: "المغادرة", save: "حفظ", saving: "جارٍ الحفظ…", cancel: "إلغاء", edit: "تعديل", del: "حذف",
    pdf: "تحميل الاستدعاء", copy: "نسخ الرسالة", copied: "تم النسخ", back: "رجوع", needName: "أدخل اسم التجمع", needDates: "اختر تاريخ البداية", saved: "تم حفظ التجمع",
    clashWarn: "{name} موجودة بالفعل في {camps} في نفس التواريخ", confirmDel: "حذف هذا التجمع؟ لا يمكن التراجع.", yes: "نعم، احذف", noSquad: "لا توجد لاعبات مستدعيات",
    pdfFail: "تعذر إنشاء ملف PDF", kept: "يتم الاحتفاظ ببرنامج التجمع وتقاريره وصوره.", dateTo: "إلى",
    tabPlayers: "اللاعبات", tabStaff: "الطاقم", tabSessions: "حلقات التدريب",
    empty: "لم يتم إضافة تفاصيل",
    categoryTactical: "تكتيكي", categoryTechnical: "تقني", categoryPhysical: "بدني", categoryTransition: "التحويل", categorySetPiece: "كرات ثابتة",
    intensityLow: "منخفضة", intensityModerate: "متوسطة", intensityHigh: "عالية",
    pdfUploadFailed: "فشل رفع ملف PDF",
    addSession: "إضافة حلقة تدريب", editSession: "تعديل الحلقة", delSession: "حذف الحلقة",
    sessTitle: "العنوان", sessDate: "التاريخ", sessTime: "الوقت", sessDescription: "الوصف", sessPdf: "تقرير PDF",
    noSessions: "لا توجد حلقات تدريب", saveSession: "حفظ", cancelSession: "إلغاء",
    uploadPdf: "رفع ملف PDF", removePdf: "إزالة ملف PDF",
    descHeading: "وصف الجلسة", descLabel: "قدم موضوع الجلسة والمحتوى والتعليمات...",
    objHeading: "الأهداف التعليمية", objLabel: "مثال. تحسين تدوير الكرة واستعادتها...",
    flowHeading: "تنظيم الجلسة", flowTime: "دقيقة", added: "تم إضافة الحلقة", updated: "تم تعديل الحلقة",
    infoHeading: "المعلومات العامة", infoTitle: "عنوان الجلسة", infoTitlePh: "مثال. الحفاظ على الكرة والانتقال",
    infoDate: "التاريخ", infoPlace: "المكان", infoPeriod: "فترة المخيم", infoStart: "وقت البداية", infoEnd: "وقت النهاية",
    infoCategory: "الفئة", infoIntensity: "الشدة",
    docsHeading: "ملفات PDF", docsSub: "أضف ملف هذه الجلسة: تمارين أو مخططات أو ورقة تحضيرية.",
    docsDrop: "أرفق المستند هنا", docsBtn: "إضافة ملف PDF", docsAccepted: "الصيغة المقبولة: PDF", docsNone: "لا يوجد مستند مضاف حتى الآن",
    practHeading: "في الممارسة", practCategory: "الفئة", practIntensity: "الشدة", practPlace: "المكان", practMaterial: "المواد",
    flowAdd: "إضافة مرحلة", flowRowLabel: "مرحلة", flowRowLabelPh: "مثال. إحماء", flowRowTimePh: "10:00",
    editSess: "تعديل الحلقة", addSess: "إضافة حلقة", saveSess: "حفظ", cancelSess: "إلغاء",
  },
}

import "@fontsource/barlow-condensed/700.css"
import "@fontsource/barlow-condensed/700-italic.css"

// Extra strings for the Figma camp screens (en / fr / ar)
const XT: Record<string, Record<string, string>> = {
  en: {
    staffSpace: "STAFF AREA", editCamp: "Edit camp", crumbCamps: "Camps", navActive: "Active section",
    navSessionsSub: "Programme, details and documents", navPlayers: "Called-up players", navPlayersSub: "View the call-ups",
    navStaffSub: "See the camp staff", progSub: "Prepare each session, share the objectives and keep every PDF in one place.",
    allSessions: "All sessions", sortAsc: "Oldest first", viewSession: "View session", pdfToAdd: "PDF to add", pdfAdded: "PDF attached",
    guide: "Each session has its description, its flow and its documents.", sessionN: "Session",
    sDone: "Done", sToday: "Today", sUpcoming: "Upcoming", pdfBadge: "PDF", docsHint: "Documents stay attached to this session so they are easy to find.",
    formSub: "Describe your session and add the documents that help prepare it.", required: "* Required", period: "Camp period: {a}.",
    descHint: "This description will be visible in the session detail.", descObj: "Description & objectives", material: "Material needed",
    materialPh: "E.g. Balls, bibs, cones", optional: "Optional", flowSub: "Add the exercises and their duration to structure the session.",
    dropPdfs: "Drop your PDFs here", or: "or", browse: "Browse documents", noDocSel: "No document selected", essential: "Everything in one place",
    ess1: "The description explains the session. PDFs complete it with exercises and diagrams.", ess2: "You can edit the session and add more documents later.",
    fillRequired: "* Fill in the required fields to save the session.", needTitle: "Add a session title before saving.", pdfBig: "is too large (max 4 MB). Compress it and try again.", pdfNotPdf: "is not a PDF.", pdfNoSession: "Session not ready. Reopen it and try again.", confirmDiscardPdfs: "PDFs added here are not saved yet. Leave and lose them?", select: "Select", placePh: "E.g. Main pitch", allSessionsBtn: "All sessions",
    campFormSub: "Set the dates, the squad, the staff and the training sessions.", campInfo: "Camp information", staffSub: "Choose the staff members who join this camp and add their role.", staffRolePh: "Role (e.g. Head coach)", noStaffMembers: "No staff members found yet.", sessionsSub: "Add the training sessions now, or later from the camp page.", createCamp: "Create camp",
    notesHeading: "After-session notes", notesPrivate: "Staff only", ratingLbl: "Session rating", notesPh: "What worked, what to fix, who stood out…", notesSave: "Save notes", notesSaved: "Saved", notesTag: "Notes added",
    totalMin: "{n} MIN", min: "min",
  },
  fr: {
    staffSpace: "ESPACE STAFF", editCamp: "Modifier le stage", crumbCamps: "Stages", navActive: "Section active",
    navSessionsSub: "Programme, détails et documents", navPlayers: "Joueuses convoquées", navPlayersSub: "Consulter les convocations",
    navStaffSub: "Voir l’encadrement du stage", progSub: "Préparez chaque séance, partagez les objectifs et centralisez les PDF.",
    allSessions: "Toutes les séances", sortAsc: "Date croissante", viewSession: "Voir la séance", pdfToAdd: "PDF à ajouter", pdfAdded: "PDF joint",
    guide: "Chaque séance dispose de sa description, de son déroulé et de ses documents.", sessionN: "Séance",
    sDone: "Terminée", sToday: "Aujourd’hui", sUpcoming: "À venir", pdfBadge: "PDF", docsHint: "Les documents restent rattachés à cette séance pour les retrouver facilement.",
    formSub: "Décrivez votre séance et ajoutez les documents utiles à sa préparation.", required: "* Obligatoire", period: "Période du stage : {a}.",
    descHint: "Cette description sera visible dans le détail de la séance.", descObj: "Description & objectifs", material: "Matériel nécessaire",
    materialPh: "Ex. Ballons, chasubles, coupelles", optional: "Facultatif", flowSub: "Ajoutez les exercices et leur durée pour structurer la séance.",
    dropPdfs: "Glissez vos PDF ici", or: "ou", browse: "Parcourir les documents", noDocSel: "Aucun document sélectionné", essential: "L’essentiel, au même endroit",
    ess1: "La description explique la séance. Les PDF viennent la compléter avec les exercices et les schémas.", ess2: "Vous pourrez modifier la séance et ajouter d’autres documents plus tard.",
    fillRequired: "* Renseignez les champs obligatoires pour créer la séance.", needTitle: "Ajoutez un titre à la séance avant d’enregistrer.", pdfBig: "est trop volumineux (max 4 Mo). Compressez-le puis réessayez.", pdfNotPdf: "n’est pas un PDF.", pdfNoSession: "Séance non prête. Rouvrez-la puis réessayez.", confirmDiscardPdfs: "Les PDF ajoutés ne sont pas encore enregistrés. Quitter et les perdre ?", select: "Sélectionner", placePh: "Ex. Terrain principal", allSessionsBtn: "Toutes les séances",
    campFormSub: "Renseignez les dates, la liste des joueuses, le staff et les séances d’entraînement.", campInfo: "Informations du stage", staffSub: "Choisissez les membres du staff présents et ajoutez leur rôle.", staffRolePh: "Rôle (ex. Entraîneur principal)", noStaffMembers: "Aucun membre du staff pour le moment.", sessionsSub: "Ajoutez les séances maintenant, ou plus tard depuis la page du stage.", createCamp: "Créer le stage",
    notesHeading: "Notes après séance", notesPrivate: "Réservé au staff", ratingLbl: "Note de la séance", notesPh: "Ce qui a fonctionné, ce qu’il faut corriger, qui s’est démarquée…", notesSave: "Enregistrer les notes", notesSaved: "Enregistré", notesTag: "Notes ajoutées",
    totalMin: "{n} MIN", min: "min",
  },
  ar: {
    staffSpace: "فضاء الطاقم", editCamp: "تعديل المعسكر", crumbCamps: "المعسكرات", navActive: "القسم الحالي",
    navSessionsSub: "البرنامج والتفاصيل والمستندات", navPlayers: "اللاعبات المستدعيات", navPlayersSub: "عرض الاستدعاءات",
    navStaffSub: "عرض الطاقم الفني للمعسكر", progSub: "حضّر كل حصة وشارك الأهداف وجمّع ملفات PDF في مكان واحد.",
    allSessions: "كل الحصص", sortAsc: "الأقدم أولاً", viewSession: "عرض الحصة", pdfToAdd: "ملف PDF للإضافة", pdfAdded: "ملف PDF مرفق",
    guide: "لكل حصة وصفها وتنظيمها ومستنداتها.", sessionN: "حصة",
    sDone: "منتهية", sToday: "اليوم", sUpcoming: "قادمة", pdfBadge: "PDF", docsHint: "تبقى المستندات مرتبطة بهذه الحصة لتسهيل إيجادها.",
    formSub: "صف حصتك وأضف المستندات المفيدة لتحضيرها.", required: "* إلزامي", period: "فترة المعسكر: {a}.",
    descHint: "سيظهر هذا الوصف في تفاصيل الحصة.", descObj: "الوصف والأهداف", material: "المعدات اللازمة",
    materialPh: "مثال. كرات، صدريات، أقماع", optional: "اختياري", flowSub: "أضف التمارين ومدتها لتنظيم الحصة.",
    dropPdfs: "اسحب ملفات PDF هنا", or: "أو", browse: "استعراض المستندات", noDocSel: "لم يتم اختيار أي مستند", essential: "كل شيء في مكان واحد",
    ess1: "الوصف يشرح الحصة وملفات PDF تكمله بالتمارين والمخططات.", ess2: "يمكنك تعديل الحصة وإضافة مستندات أخرى لاحقاً.",
    fillRequired: "* املأ الحقول الإلزامية لحفظ الحصة.", needTitle: "أضف عنوانًا للحصة قبل الحفظ.", pdfBig: "كبير جدًا (الحد الأقصى 4 ميغابايت). قلّل حجمه وحاول مجددًا.", pdfNotPdf: "ليس ملف PDF.", pdfNoSession: "الجلسة غير جاهزة. أعد فتحها ثم حاول مجددا.", confirmDiscardPdfs: "ملفات PDF المضافة غير محفوظة بعد. هل تريد المغادرة وفقدها؟", select: "اختر", placePh: "مثال. الملعب الرئيسي", allSessionsBtn: "كل الحصص",
    campFormSub: "حدد التواريخ والقائمة والطاقم وحصص التدريب.", campInfo: "معلومات المعسكر", staffSub: "اختر أعضاء الطاقم المشاركين وأضف دورهم.", staffRolePh: "الدور (مثال. المدرب الرئيسي)", noStaffMembers: "لا يوجد أعضاء في الطاقم بعد.", sessionsSub: "أضف حصص التدريب الآن أو لاحقاً من صفحة المعسكر.", createCamp: "إنشاء المعسكر",
    notesHeading: "ملاحظات بعد الحصة", notesPrivate: "للطاقم فقط", ratingLbl: "تقييم الحصة", notesPh: "ما نجح، ما يجب تصحيحه، من تميّز…", notesSave: "حفظ الملاحظات", notesSaved: "تم الحفظ", notesTag: "تمت إضافة ملاحظات",
    totalMin: "{n} د", min: "د",
  },
}

const CD_CSS = `
.cd{--cd-bg:#091324;--cd-bar:#0d203b;--cd-card:#10233d;--cd-line:#293d58;--cd-text:#f5f7fc;--cd-dim:#a5b4ca;--cd-red:#f20b3d;--cd-pink:#ff6a8b;--cd-pink2:#ff7190;--cd-act:#331a30;--cd-inset:#192d49;--cd-field:#0c1b30;--cd-fline:#304660;--cd-dash:#456080;--cd-chip:#1f3049;--cd-num:#1b304c;--cd-tag:#bfcde0;--cd-guide:#101f35;--cd-sel:#8c2b49;--cd-onred:#f5f7fc;
background:var(--cd-bg);color:var(--cd-text);min-height:100vh;display:flex;flex-direction:column;font-family:Inter,system-ui,sans-serif}
html[data-theme="light"] .cd{--cd-bg:#f2f5fa;--cd-bar:#ffffff;--cd-card:#ffffff;--cd-line:#d3dce9;--cd-text:#0d203b;--cd-dim:#5b6c85;--cd-red:#e0093a;--cd-pink:#d4234d;--cd-pink2:#d4234d;--cd-act:#fde8ee;--cd-inset:#eef3f9;--cd-field:#f7f9fc;--cd-fline:#c4cfdf;--cd-dash:#9fb0c7;--cd-chip:#e5ecf5;--cd-num:#e8eef6;--cd-tag:#3f5170;--cd-guide:#e9eff7;--cd-sel:#e58aa3}
.cd *{box-sizing:border-box}
.cd button{font-family:inherit;cursor:pointer}
.cd-disp{font-family:'Barlow Condensed',Inter,sans-serif;font-weight:700}
.cd-ital{font-style:italic}
.cd-bar{background:var(--cd-bar);display:flex;align-items:center;gap:14px;padding:20px 48px;position:sticky;top:0;z-index:100}
.cd-bar h1{text-transform:uppercase;flex:1;min-width:0;margin:0;font-size:22px;line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cd-ico{display:inline-flex;width:20px;height:20px;flex:none;color:var(--cd-text)}
.cd-iconbtn{background:none;border:0;padding:0;display:inline-flex;color:var(--cd-text)}
.cd-tiny{font-size:10px;font-weight:600;color:var(--cd-dim);white-space:nowrap}
.cd-btn{display:inline-flex;align-items:center;gap:9px;padding:13px;border:1px solid var(--cd-line);border-radius:7px;background:transparent;color:var(--cd-text);font-size:12px;font-weight:600;line-height:1.4;white-space:nowrap}
.cd-btn.sm{padding:12px;border-radius:6px;gap:6px;line-height:1.45}
.cd-btn:hover{border-color:var(--cd-dim)}
.cd-btn:disabled{opacity:.5;cursor:default}
.cd-red{background:var(--cd-red);border-color:var(--cd-red);color:var(--cd-onred);border-radius:6px;padding:12px;font-size:12px;font-weight:600;line-height:1.45;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.cd-red:hover{filter:brightness(1.08)}
.cd-red:disabled{opacity:.5;cursor:default}
.cd-wrap{width:100%;padding-inline:72px}
.cd-head{padding-top:36px;padding-bottom:28px;display:flex;flex-direction:column;gap:16px}
.cd-crumb{font-size:11px;font-weight:600;color:var(--cd-dim);white-space:pre}
.cd-title{display:flex;align-items:center;gap:12px}
.cd-title h2{flex:1;min-width:0;margin:0;font-size:44px;line-height:1.4}
.cd-chipb{background:var(--cd-chip);color:var(--cd-dim);padding:6px;border-radius:5px;font-size:10px;font-weight:600;line-height:1.4;white-space:nowrap;text-transform:uppercase}
.cd-chipb.live{background:var(--cd-red);color:#fff}
.cd-dates{display:flex;flex-wrap:wrap;align-items:center;gap:12px;font-size:14px;color:var(--cd-dim);line-height:1.4}
.cd-actions{display:flex;flex-wrap:wrap;gap:12px}
.cd-nav{display:flex;gap:16px;padding-bottom:34px}
.cd-navc{flex:1 1 0;min-width:0;text-align:start;display:flex;flex-direction:column;gap:15px;padding:20px;border-radius:10px;background:var(--cd-card);border:1px solid var(--cd-line);color:var(--cd-text)}
.cd-navc.on{background:var(--cd-act);border:1.5px solid var(--cd-red);padding:19.5px}
.cd-navc .top{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%}
.cd-navc .lbl{flex:1;font-size:9px;font-weight:600;color:#ff8aa3;text-transform:uppercase;white-space:nowrap}
.cd-navc .t{font-size:21px;line-height:1.4}
.cd-navc .s{font-size:11px;color:var(--cd-dim);line-height:1.4;margin-top:3px}
.cd-navc.on .ico{color:var(--cd-pink)}
[dir="rtl"] .cd .flip{transform:scaleX(-1)}
.cd-prog{display:flex;flex-direction:column;gap:24px;padding-bottom:36px}
.cd-ph{display:flex;align-items:center;gap:12px}
.cd-ph .l{flex:1;min-width:0}
.cd-ph h3{margin:0;font-size:28px;line-height:1.45;text-transform:uppercase}
.cd-ph p{margin:4px 0 0;font-size:13px;color:var(--cd-dim);line-height:1.45}
.cd-filters{display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:space-between}
.cd-list{display:flex;flex-direction:column;gap:14px}
.cd-sess{display:flex;align-items:center;gap:22px;padding:22px;border-radius:9px;background:var(--cd-card);border:1px solid var(--cd-line);width:100%}
.cd-sess.hot{border-color:var(--cd-sel)}
.cd-date{width:64px;flex:none;background:var(--cd-inset);border-radius:7px;padding:12px;display:flex;flex-direction:column;align-items:center;line-height:1.45}
.cd-date b{font-size:29px;font-weight:700}
.cd-date span{font-size:10px;font-weight:600;color:var(--cd-dim)}
.cd-sum{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}
.cd-sum .h{display:flex;align-items:center;gap:12px;line-height:1.45}
.cd-sum .h .n{font-size:21px}
.cd-sum .h .k{font-size:11px;color:var(--cd-dim)}
.cd-sum .m{font-size:11px;color:var(--cd-dim);line-height:1.45}
.cd-sum .d{font-size:12px;color:var(--cd-dim);line-height:1.45}
.cd-sum .g{font-size:10px;color:var(--cd-tag);line-height:1.45}
.cd-guide{display:flex;align-items:center;gap:12px;padding:16px;border-radius:8px;background:var(--cd-guide);font-size:12px;line-height:1.45;color:var(--cd-dim)}
.cd-guide b{font-size:11px;font-weight:600;color:var(--cd-pink)}
.cd-foot{margin-top:auto;border-top:1px solid var(--cd-line);display:flex;align-items:flex-start;justify-content:space-between;padding-top:20px;padding-bottom:24px;color:var(--cd-dim);line-height:1.45}
.cd-card{background:var(--cd-card);border:1px solid var(--cd-line);border-radius:10px;padding:24px;display:flex;flex-direction:column;gap:18px;width:100%}
.cd-card.f{gap:20px}
.cd-card h4{margin:0;font-size:23px;line-height:1.45;text-transform:uppercase}
.cd-cardh{display:flex;align-items:center;gap:12px}
.cd-cardh h4{flex:1}
.cd-ws{display:flex;gap:24px;align-items:flex-start;padding-bottom:34px}
.cd-ws .main{flex:0 0 680px;max-width:100%;display:flex;flex-direction:column;gap:20px;min-width:0}
.cd-ws .side{flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:20px}
.cd-sub{padding-top:32px;padding-bottom:28px;display:flex;flex-direction:column;gap:17px}
.cd-eyebrow{font-size:10px;font-weight:600;color:var(--cd-pink);text-transform:uppercase;line-height:1.4}
.cd-meta{display:flex;flex-wrap:wrap;align-items:center;gap:12px;font-size:13px;color:var(--cd-dim);line-height:1.4}
.cd-obj{background:var(--cd-inset);border-radius:6px;padding:16px;display:flex;flex-direction:column;gap:9px;font-size:12px;line-height:1.55}
.cd-obj p{margin:0;color:var(--cd-dim);white-space:pre-wrap}
.cd-phase{display:flex;align-items:center;gap:14px}
.cd-phase .no{background:var(--cd-num);border-radius:6px;padding:9px;font-size:13px;font-weight:600;color:var(--cd-pink2);line-height:1.55;width:38px;flex:none;text-align:center}
.cd-phase .nm{flex:1;min-width:0;font-size:13px;font-weight:600;line-height:1.55}
.cd-phase .du{font-size:11px;color:var(--cd-dim)}
.cd-drop{background:var(--cd-field);border:1px dashed var(--cd-dash);border-radius:8px;padding:20px;display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center;line-height:1.55}
.cd-pdfb{background:var(--cd-act);color:var(--cd-pink);border-radius:7px;padding:11px;font-size:15px;white-space:pre}
.cd-pr dt{font-size:10px;font-weight:600;color:var(--cd-dim);line-height:1.55}
.cd-pr dd{margin:4px 0 0;font-size:12px;line-height:1.55}
.cd-field{width:100%;background:var(--cd-field);border:1px solid var(--cd-fline);border-radius:6px;padding:13px;font:400 13px/1.45 Inter,system-ui,sans-serif;color:var(--cd-text);outline:none;color-scheme:dark}
html[data-theme="light"] .cd .cd-field{color-scheme:light}
.cd-field::placeholder{color:var(--cd-dim)}
.cd-field:focus{border-color:var(--cd-red)}
textarea.cd-field{resize:vertical}
.cd-lab{font-size:12px;font-weight:600;line-height:1.45;color:var(--cd-text);display:block;margin-bottom:8px}
.cd-fgrid{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.cd-hint{font-size:11px;color:var(--cd-dim);line-height:1.45;margin:0}
.cd-formbar{position:sticky;bottom:0;background:var(--cd-bg);border-top:1px solid var(--cd-line);display:flex;align-items:center;gap:12px;padding-top:28px;padding-bottom:28px;z-index:50}
.cd-formbar p{flex:1;margin:0;font-size:11px;color:var(--cd-dim)}
.cd-pdfrow{display:flex;align-items:center;gap:10px;width:100%;padding:10px 12px;border:1px solid var(--cd-line);border-radius:8px;background:var(--cd-field);color:var(--cd-text)}
.cd-pdfrow:hover{border-color:var(--cd-dim)}
.cd-pcard{padding:14px;border:1px solid var(--cd-line);background:var(--cd-card);border-radius:9px}
@media (max-width:1000px){
.cd-bar{padding:16px 20px}.cd-wrap{padding-inline:20px}.cd-title h2{font-size:34px}
.cd-nav{flex-direction:column}.cd-ws{flex-direction:column}.cd-ws .main{flex:1 1 auto;width:100%}.cd-ws .side{width:100%}
.cd-sess{flex-wrap:wrap;gap:14px;padding:16px}.cd-sess>.cd-btn{width:100%;justify-content:center}.cd-ph .l{flex:1 1 100%}.cd-bar .cd-tiny{display:none}.cd-ph{flex-wrap:wrap}.cd-fgrid{grid-template-columns:1fr}.cd-formbar{flex-wrap:wrap}
}
`

const localToday = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
const dayDiff = (a: string, b: string) => Math.round((new Date(b + "T00:00:00").getTime() - new Date(a + "T00:00:00").getTime()) / 86400000)
const emptyCamp = (cat: string | null): Stage => ({
  name: "", location: "", country: "", state: "", hotel: "", arrivalDate: "", departureDate: "", startDate: "", endDate: "",
  teamCategory: cat || "SENIORS", program: [], players: [], staff: [], staffRoles: [], reportUrl: "", reportName: "", images: [],
})

const Bar = ({ title, onBack, right, backLabel }: { title: string; onBack: () => void; right?: React.ReactNode; backLabel: string }) => (
  <div className="sticky top-0 z-[100] border-b border-[rgba(var(--line-rgb),.12)] bg-[var(--c-bg)]">
    <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button onClick={onBack} aria-label={backLabel} className="p-2 rounded-lg hover:bg-[var(--c-panel3)] text-[var(--c-text)]"><ChevronLeft size={18} /></button>
        <h1 className="text-sm font-black italic uppercase tracking-wider text-[var(--c-text)] truncate">{title}</h1>
      </div>
      <div className="flex items-center gap-2">{right}<ThemeToggle className="p-2" /></div>
    </div>
  </div>
)

export function CampsConvocation({ open, onClose, stages, members, teamCat, canManage, onSave, onDelete, user }: Props) {
  const { lang } = useTranslate()
  const t = (k: string, v?: Record<string, string | number>) => {
    let s = (S[lang] || S.en)[k] ?? S.en[k] ?? k
    if (v) for (const key of Object.keys(v)) s = s.split("{" + key + "}").join(String(v[key]))
    return s
  }
  const LOCALES: Record<string, string> = { en: "en-GB", fr: "fr-FR", ar: "ar-TN" }
  const fmtD = (iso: string): string => {
    if (!iso) return ""
    const [y, m, d] = iso.split("-").map(Number)
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(LOCALES[lang] || "fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
  }
  const fmtCampRange = (s: { startDate: string; endDate: string }): string => {
    const a = fmtD(s.startDate), b = fmtD(s.endDate)
    if (a && b && s.endDate !== s.startDate) return `${a} ${t("dateTo")} ${b}`
    return a || b
  }
  const [view, setView] = useState<"list" | "detail" | "edit" | "campEdit">("list")
  const [current, setCurrent] = useState<Stage | null>(null)
  const [draft, setDraft] = useState<Stage>(emptyCamp(teamCat))
  const [q, setQ] = useState("")
  const [pq, setPq] = useState("")
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const flash = (m: string, ms = 1800) => { setToast(m); setTimeout(() => setToast(null), ms) }
  const [titleErr, setTitleErr] = useState(false)

  const [editingSession, setEditingSession] = useState<Session | null>(null)
  const [sessionBusy, setSessionBusy] = useState(false)
  const [isAddingSession, setIsAddingSession] = useState(false)
  const [noteDraft, setNoteDraft] = useState<{ id: number; text: string; rating: number } | null>(null)
  const [noteSaved, setNoteSaved] = useState(false)
  const [sessCtx, setSessCtx] = useState<"camp" | "draft">("camp")
  const [tab, setTab] = useState<"players" | "staff" | "sessions">("sessions")
  const [openSession, setOpenSession] = useState<Session | null>(null)

  const today = localToday()
  const status = (s: Stage): { key: "live" | "upcoming" | "done"; line: string } => {
    if (s.endDate && s.endDate < today) return { key: "done", line: t("done") }
    if (s.startDate && s.startDate > today) {
      const n = dayDiff(today, s.startDate)
      return { key: "upcoming", line: n <= 1 ? t("tomorrow") : t("inDays", { n }) }
    }
    const total = s.startDate && s.endDate ? dayDiff(s.startDate, s.endDate) + 1 : "?"
    return { key: "live", line: t("dayOf", { a: Math.max(1, s.startDate ? dayDiff(s.startDate, today) + 1 : 1), b: total }) }
  }

  const camps = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return [...stages]
      .filter(s => !teamCat || !s.teamCategory || s.teamCategory === teamCat)
      .filter(s => !needle || `${s.name} ${s.location} ${s.country}`.toLowerCase().includes(needle))
      .sort((a, b) => (b.startDate || "").localeCompare(a.startDate || ""))
  }, [stages, q, teamCat])

  const roster = useMemo(() => members.filter(m => m.name && (m.role || "").toUpperCase() === "PLAYERS"), [members])
  const convMembers = useMemo(() => members.filter(m => m.name).map(m => ({ id: m.id, name: m.name, role: m.role, position: m.position, club: m.club })), [members])

  const programSessions = useMemo(() => {
    const sessions = Array.isArray(current?.program) ? current.program : []
    return [...sessions].sort((a, b) => `${a.date || ""} ${a.time || ""}`.localeCompare(`${b.date || ""} ${b.time || ""}`))
  }, [current])

  const pdfsOf = (s: any): { url: string; name: string }[] =>
    Array.isArray(s?.pdfs) ? s.pdfs.filter((f: any) => f?.url) : (s?.pdfUrl ? [{ url: s.pdfUrl, name: s.pdfName || "" }] : [])
  const saveNotes = async (sid: number, text: string, rating: number) => {
    if (!current?.id) return
    const updated = (current.program || []).map((z: any) => z.id === sid ? { ...z, notes: text.trim(), rating } : z)
    setBusy(true)
    const ok = await onSave({ ...current, program: updated })
    setBusy(false)
    if (ok) {
      setCurrent(prev => prev ? { ...prev, program: updated } : prev)
      setOpenSession(updated.find((z: any) => z.id === sid) || null)
      setNoteDraft(null); setNoteSaved(true); setTimeout(() => setNoteSaved(false), 1800)
    }
  }
  const startAddSession = (ctx: "camp" | "draft" = "camp") => { setSessCtx(ctx); setEditingSession({ id: Date.now(), date: "", time: "", title: "", description: "", pdfUrl: "", pdfName: "" }); setIsAddingSession(true); setView("edit") }
  const startEditSession = (s: any, ctx: "camp" | "draft" = "camp") => {
    setSessCtx(ctx); setIsAddingSession(false); setView("edit")
    const sess: any = { id: s.id, date: "", time: "", title: "", description: "", pdfUrl: "", pdfName: "", ...s }
    if (sess.id == null) {
      // Legacy sessions were stored without an id. Without one the PDF upload
      // bails out silently (file picked, nothing happens) and saving would
      // append a duplicate instead of replacing the row — so give it an id
      // here and sync the stored row to match.
      sess.id = Date.now()
      const sync = (arr: any[]) => (arr || []).map((z: any) => (z === s ? sess : z))
      if (ctx === "draft") setDraft(d => ({ ...d, program: sync(d.program) }))
      else setCurrent(prev => prev ? { ...prev, program: sync(prev.program) } : prev)
    }
    setEditingSession(sess)
  }
  const cancelSession = () => {
    const e = editingSession
    if (e) {
      // PDFs uploaded into the form live only in memory until the session is
      // saved — leaving now would strand them in storage with no way back.
      const stored = sessCtx === "draft"
        ? (draft.program || []).find((z: any) => z.id === e.id)
        : (current?.program || []).find((z: any) => z.id === e.id)
      if (pdfsOf(e).length > pdfsOf(stored).length && !window.confirm(x("confirmDiscardPdfs"))) return
    }
    setEditingSession(null); setIsAddingSession(false); setView(sessCtx === "draft" ? "campEdit" : current ? "detail" : "list")
  }

  const saveSession = async () => {
    const e = editingSession
    if (!e) return
    if (!e.title.trim()) { setTitleErr(true); flash(x("needTitle"), 4000); document.getElementById("cd-sess-title")?.focus(); return false }
    const list = pdfsOf(e)
    const session = { ...e, id: e.id, pdfs: list, pdfUrl: list[0]?.url || "", pdfName: list[0]?.name || "" }
    if (sessCtx === "draft") {
      setDraft(d => { const arr = [...(d.program || [])]; const k = arr.findIndex((z: any) => z.id === session.id); if (k >= 0) arr[k] = session; else arr.push(session); return { ...d, program: arr } })
      setEditingSession(null); setIsAddingSession(false); setView("campEdit")
      return true
    }
    if (!current?.id) return
    const updated = current.program ? [...current.program] : []
    const idx = updated.findIndex((s: any) => s.id === session.id)
    if (idx >= 0) updated[idx] = session
    else updated.push(session)
    setBusy(true)
    const ok = await onSave({ ...current, program: updated })
    setBusy(false)
    if (ok) { setEditingSession(null); setIsAddingSession(false); setCurrent(prev => prev ? { ...prev, program: updated } : prev); setOpenSession(session); setView("detail") }
    return ok
  }

  const deleteSession = async (id: number, ctx: "camp" | "draft" = "camp") => {
    if (ctx === "draft") {
      if (!window.confirm(t("confirmDel"))) return
      setDraft(d => ({ ...d, program: (d.program || []).filter((z: any) => z.id !== id) }))
      return
    }
    if (!current?.id) return
    if (!window.confirm(t("confirmDel"))) return
    const updated = (current.program || []).filter((s: any) => s.id !== id)
    setBusy(true)
    const ok = await onSave({ ...current, program: updated })
    setBusy(false)
    if (ok) { setEditingSession(null); setCurrent(prev => prev ? { ...prev, program: updated } : prev); if (openSession?.id === id) setOpenSession(null); setView("detail") }
  }

  const uploadSessionPdfs = async (files: File[]) => {
    if (files.length === 0) return
    if (!editingSession?.id) { flash(x("pdfNoSession"), 5000); return }
    const MAX = 4 * 1024 * 1024 // stays under the host's request-size cap
    setSessionBusy(true)
    try {
      for (const f of files) {
        if (!(f.type === "application/pdf" || /\.pdf$/i.test(f.name))) { flash(`${f.name} ${x("pdfNotPdf")}`, 4000); continue }
        if (f.size > MAX) { flash(`${f.name} ${x("pdfBig")}`, 5000); continue }
        const fd = new FormData()
        fd.append("file", f)
        fd.append("folder", "camps-reports")
        const r = await fetch("/api/upload", { method: "POST", headers: await authHeaders(), body: fd })
        const d = await r.json().catch(() => null)
        if (!d?.path) { flash(d?.error ? `${t("pdfUploadFailed")}: ${d.error}` : t("pdfUploadFailed"), 5000); continue }
        const item = { url: `/api/image?path=${encodeURIComponent(d.path)}`, name: f.name }
        setEditingSession(prev => prev ? { ...prev, pdfs: [...pdfsOf(prev), item] } : prev)
      }
    } catch { flash(t("pdfUploadFailed"), 5000) }
    finally { setSessionBusy(false) }
  }

  const label = "block text-[10px] font-black uppercase tracking-widest text-[var(--c-textDim)] mb-1.5"
  const input = "w-full px-3 py-2.5 rounded-xl bg-[var(--c-panel3)] border border-[rgba(var(--line-rgb),.2)] text-[var(--c-text)] text-[13px] font-semibold outline-none focus:border-[#f6c744]/60"
  const pill = (k: "live" | "upcoming" | "done") =>
    k === "live" ? "bg-[#E30613] text-white" : k === "upcoming" ? "bg-[#f6c744]/20 text-[var(--acc-gold)]" : "bg-[var(--c-panel3)] text-[var(--c-textDim)]"
  const textarea = `${input} min-h-[110px] resize-y leading-relaxed`

  // squad picker helpers (camp edit view)
  const visiblePlayers = useMemo(() => {
    const needle = pq.trim().toLowerCase()
    return roster.filter(m => !needle || `${m.name} ${m.position || ""} ${m.club || ""}`.toLowerCase().includes(needle))
  }, [roster, pq])
  const clashOf = (memberId: number) => clashingCamps(draft, stages, memberId)
  const togglePlayer = (id: number) =>
    setDraft(d => ({ ...d, players: d.players.includes(id) ? d.players.filter(x => x !== id) : [...d.players, id] }))

  const startEdit = () => {
    if (!current) return
    setDraft({ ...current, players: [...(current.players || [])], staff: [...(current.staff || [])], program: [...(current.program || [])] })
    setMore(false); setPq(""); setView("campEdit")
  }

  const save = async () => {
    if (!draft.name.trim()) return flash(t("needName"))
    if (!draft.startDate) return flash(t("needDates"))
    setBusy(true)
    const ok = await onSave(draft)
    setBusy(false)
    if (ok) {
      setCurrent(draft); setView("detail")
    }
  }

  const remove = async () => {
    if (!current?.id) return
    if (!window.confirm(t("confirmDel"))) return
    setBusy(true)
    const ok = onDelete ? await onDelete(current.id) : false
    setBusy(false)
    if (ok) { setCurrent(null); setView("list") }
  }

  const Toast = toast ? <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[600] w-max max-w-[300px] px-3 py-1.5 rounded-lg bg-[var(--c-text)] text-[var(--c-bg)] text-[11px] leading-tight font-semibold text-center shadow-md">{toast}</div> : null

  // ─── LIST ───
  if (view === "list") {
    return (
      <div className="min-h-screen flex flex-col">
        <Bar backLabel={t("back")} title={t("title")} onBack={onClose} right={canManage ? (
          <button onClick={() => { setDraft(emptyCamp(teamCat)); setMore(false); setPq(""); setView("campEdit") }} aria-label={t("newCamp")} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E30613] text-white text-[11px] font-black uppercase tracking-wider hover:brightness-110">
            <Plus size={14} /> <span className="hidden sm:inline">{t("newCamp")}</span>
          </button>) : undefined} />
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">
          <div className="relative mb-5">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--c-textDim)]" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder={t("search")} className={`${input} pl-10`} />
          </div>
          {camps.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-[15px] font-black uppercase tracking-wider text-[var(--c-text)]">{t("none")}</p>
              <p className="mt-2 text-[12px] text-[var(--c-textDim)]">{t("noneHint")}</p>
              {canManage && <button onClick={() => { setDraft(emptyCamp(teamCat)); setMore(false); setPq(""); setView("campEdit") }} className="mt-5 px-4 py-2.5 rounded-xl bg-[#E30613] text-white text-[11px] font-black uppercase tracking-wider">{t("newCamp")}</button>}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {camps.map(s => {
                const st = status(s)
                return (
                  <button key={s.id ?? s.name} onClick={() => { setCurrent(s); setEditingSession(null); setView("detail") }} className="text-left p-4 rounded-2xl bg-[var(--c-panel3)] border border-[rgba(var(--line-rgb),.15)] hover:border-[#f6c744]/50 transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-[15px] font-black uppercase leading-tight text-[var(--c-text)]">{s.name}</h3>
                      <span className={`shrink-0 px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${pill(st.key)}`}>{st.line}</span>
                    </div>
                    <p className="mt-3 flex items-center gap-2 text-[12px] font-semibold text-[var(--c-textDim)]"><Calendar size={13} />{fmtCampRange(s) || "—"}</p>
                    <p className="mt-1.5 flex items-center gap-2 text-[12px] font-semibold text-[var(--c-textDim)]"><MapPin size={13} />{[s.location, s.country].filter(Boolean).join(", ") || "—"}</p>
                    <p className="mt-1.5 flex items-center gap-2 text-[12px] font-bold text-[var(--acc-gold)]"><Users size={13} />{(s.players || []).length} {t("players")}</p>
                  </button>
                )
              })}
            </div>
          )}
        </div>
        {Toast}
      </div>
    )
  }

  // ─── CAMP DETAIL: Figma design (nav cards = Sessions / Players / Staff) ───
  const x = (k: string, v?: Record<string, string | number>) => {
    let s = (XT[lang] || XT.en)[k] ?? XT.en[k] ?? k
    if (v) for (const key of Object.keys(v)) s = s.split("{" + key + "}").join(String(v[key]))
    return s
  }
  const IC = { size: 20, strokeWidth: 1.75 }
  const CdBar = ({ title, onBack, right }: { title: string; onBack: () => void; right?: React.ReactNode }) => (
    <div className="cd-bar">
      <button className="cd-iconbtn" onClick={onBack} aria-label={t("back")}><span className="cd-ico"><ChevronLeft {...IC} className="flip" /></span></button>
      <h1 className="cd-disp cd-ital">{title}</h1>
      <span className="cd-tiny" style={{ textTransform: "uppercase" }}>{x("staffSpace")}</span>
      {right}
      <ThemeToggle className="p-2" />
    </div>
  )
  const minutesBetween = (a?: string, b?: string) => {
    if (!a || !b) return 0
    const [h1, m1] = a.split(":").map(Number), [h2, m2] = b.split(":").map(Number)
    const d = h2 * 60 + m2 - (h1 * 60 + m1)
    return d > 0 ? d : 0
  }
  const dayParts = (iso?: string) => {
    if (!iso) return { d: "—", m: "" }
    const [y, m, d] = iso.split("-").map(Number)
    const dt = new Date(Date.UTC(y, m - 1, d))
    return { d: String(d).padStart(2, "0"), m: dt.toLocaleDateString(LOCALES[lang] || "fr-FR", { month: "short", timeZone: "UTC" }).replace(".", "").toUpperCase() + (lang === "fr" ? "." : "") }
  }
  const longDate = (iso?: string) => {
    if (!iso) return ""
    const [y, m, d] = iso.split("-").map(Number)
    const s = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(LOCALES[lang] || "fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    return s.charAt(0).toUpperCase() + s.slice(1)
  }
  const sessState = (s: any) => (s.date && s.date < today ? "sDone" : s.date === today ? "sToday" : "sUpcoming")
  const intensityKey = (v?: string) => v === "low" ? "intensityLow" : v === "high" ? "intensityHigh" : v === "moderate" ? "intensityModerate" : ""
  const categoryKey = (v?: string) => v ? "category" + v.charAt(0).toUpperCase() + v.slice(1) : ""

  const downloadConvocation = async () => {
    if (!current) return
    try {
      const bytes = await buildConvocationPdf(current as any, convMembers, toConvLang(lang))
      const blob = new Blob([bytes as BlobPart], { type: "application/pdf" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url; a.download = `convocation-${(current.name || "camp").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.pdf`
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
    } catch { flash(t("pdfFail")) }
  }

  if (view === "detail" && current) {
    const sessions = programSessions
    // Only members who are still players: a saved roster can hold ids of
    // people who have since been converted to staff (e.g. an assistant coach
    // who was a player when the camp squad was picked).
    const calledPlayers = ((current.players || []) as number[]).map(id => members.find(m => m.id === id)).filter((m: any) => m && (m.role || "").toUpperCase() === "PLAYERS")
    const calledStaff = ((current.staff || []) as number[]).map(id => members.find(m => m.id === id)).filter(Boolean)
    const staffRole = (id: number) => ((current.staffRoles || []).find(r => r.memberId === id)?.role || "")
    const st = status(current)
    const nextIdx = sessions.findIndex(s => s.date && s.date >= today)
    const place = [current.location, current.country].filter(Boolean).join(", ")
    const crumbName = current.name || ""

    // ── session detail ──
    const sessionDetail = (s: any) => {
      const dur = minutesBetween(s.time, s.endTime)
      const flowRows: { time: string; label: string }[] = []
      if (Array.isArray(s.flow)) for (const f of s.flow) { if (f?.time || f?.label) flowRows.push({ time: f.time || "", label: f.label || "" }) }
      const idx = sessions.findIndex(z => z.id === s.id)
      const objLines = String(s.objectives || "").split("\n").map(l => l.trim()).filter(Boolean)
      const descParts = String(s.description || "").split(/\n+/).filter(Boolean)
      const catLabel = s.category && S.en[categoryKey(s.category)] ? t(categoryKey(s.category)) : (s.category || "")
      const intLabel = s.intensity && intensityKey(s.intensity) ? t(intensityKey(s.intensity)) : ""
      const metaPlace = s.place || current.location
      return (
        <div className="cd">
          <style>{CD_CSS}</style>
          <CdBar title={current.name} onBack={() => setOpenSession(null)} right={canManage ? (
            <button className="cd-btn" onClick={startEdit}><span className="cd-ico"><Pencil {...IC} /></span>{x("editCamp")}</button>) : undefined} />
          <div className="cd-wrap cd-sub">
            <button className="cd-iconbtn" onClick={() => setOpenSession(null)} style={{ gap: 12, alignItems: "center", color: "var(--cd-dim)", fontSize: 12 }}>
              <span className="cd-ico" style={{ color: "var(--cd-dim)" }}><ChevronLeft {...IC} className="flip" /></span>
              <span style={{ whiteSpace: "pre" }}>{crumbName}  /  {t("tabSessions")}</span>
            </button>
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 7 }}>
                <span className="cd-eyebrow" style={{ whiteSpace: "pre" }}>{x("sessionN")} {String(idx + 1).padStart(2, "0")}</span>
                <h2 className="cd-disp cd-ital" style={{ margin: 0, fontSize: 36, lineHeight: 1.4, textTransform: "uppercase" }}>{s.title}</h2>
              </div>
              {canManage && (
                <div style={{ display: "flex", gap: 10 }}>
                  <button className="cd-btn" onClick={() => startEditSession(s)}><span className="cd-ico"><Pencil {...IC} /></span>{t("editSession")}</button>
                  <button className="cd-btn" onClick={() => deleteSession(s.id)} style={{ color: "var(--cd-pink)" }}><span className="cd-ico" style={{ color: "var(--cd-pink)" }}><Trash2 {...IC} /></span>{t("delSession")}</button>
                </div>
              )}
            </div>
            <div className="cd-meta">
              <span className="cd-chipb">{x(sessState(s))}</span>
              {s.date && <span>{longDate(s.date)}</span>}
              {s.time && <span>•  {s.time}{s.endTime ? ` – ${s.endTime}` : ""}</span>}
              {dur > 0 && <span>•  {dur} {x("min")}</span>}
              {metaPlace && <span>•  {metaPlace}</span>}
            </div>
          </div>

          <div className="cd-wrap cd-ws">
            <div className="main">
              <div className="cd-card">
                <h4 className="cd-disp">{t("descHeading")}</h4>
                {descParts.length === 0 ? <p style={{ margin: 0, fontSize: 13, color: "var(--cd-dim)" }}>{t("empty")}</p> : descParts.map((p, i) => (
                  <p key={i} style={{ margin: 0, fontSize: i === 0 ? 14 : 13, lineHeight: 1.55, color: i === 0 ? "var(--cd-text)" : "var(--cd-dim)" }}>{p}</p>
                ))}
                {objLines.length > 0 && (
                  <div className="cd-obj">
                    <p style={{ color: "var(--cd-text)", fontWeight: 600 }}>{t("objHeading")}</p>
                    {objLines.map((l, i) => <p key={i}>{String(i + 1).padStart(2, "0")}   {l}</p>)}
                  </div>
                )}
              </div>
              <div className="cd-card">
                <div className="cd-cardh">
                  <h4 className="cd-disp">{t("flowHeading")}</h4>
                  {dur > 0 && <span style={{ fontSize: 10, fontWeight: 600, color: "var(--cd-pink)" }}>{x("totalMin", { n: dur })}</span>}
                </div>
                {flowRows.length === 0 ? <p style={{ margin: 0, fontSize: 13, color: "var(--cd-dim)" }}>{t("empty")}</p> : flowRows.map((f, i) => (
                  <div key={i} className="cd-phase">
                    <span className="no">{String(i + 1).padStart(2, "0")}</span>
                    <span className="nm">{f.label}</span>
                    <span className="du">{f.time}</span>
                  </div>
                ))}
              </div>
              {canManage && (() => {
                const nd = noteDraft && noteDraft.id === s.id ? noteDraft : { id: s.id, text: s.notes || "", rating: s.rating || 0 }
                const dirty = nd.text.trim() !== (s.notes || "").trim() || nd.rating !== (s.rating || 0)
                return (
                  <div className="cd-card">
                    <div className="cd-cardh">
                      <h4 className="cd-disp">{x("notesHeading")}</h4>
                      <span style={{ fontSize: 10, fontWeight: 600, color: "var(--cd-dim)", textTransform: "uppercase" }}>{x("notesPrivate")}</span>
                    </div>
                    <div>
                      <span className="cd-lab">{x("ratingLbl")}</span>
                      <div style={{ display: "flex", gap: 6 }}>
                        {[1, 2, 3, 4, 5].map(n => (
                          <button key={n} type="button" aria-label={`${n}/5`} onClick={() => setNoteDraft({ ...nd, rating: nd.rating === n ? 0 : n })} style={{ background: "none", border: 0, padding: 2, color: n <= nd.rating ? "var(--cd-red)" : "var(--cd-fline)", display: "inline-flex" }}>
                            <Star size={24} fill={n <= nd.rating ? "currentColor" : "none"} />
                          </button>
                        ))}
                      </div>
                    </div>
                    <textarea className="cd-field" style={{ minHeight: 120 }} value={nd.text} placeholder={x("notesPh")} onChange={e => setNoteDraft({ ...nd, text: e.target.value })} />
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <button type="button" className="cd-red" disabled={busy || !dirty} onClick={() => saveNotes(s.id, nd.text, nd.rating)}>{busy ? t("saving") : x("notesSave")}</button>
                      {noteSaved && !dirty && <span style={{ fontSize: 12, color: "var(--cd-dim)", display: "inline-flex", alignItems: "center", gap: 4 }}><Check size={14} />{x("notesSaved")}</span>}
                    </div>
                  </div>
                )
              })()}
            </div>
            <div className="side">
              <div className="cd-card">
                <div className="cd-cardh">
                  <h4 className="cd-disp">{t("docsHeading")}</h4>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "var(--cd-dim)" }}>{pdfsOf(s).length}</span>
                </div>
                <p style={{ margin: 0, fontSize: 12, lineHeight: 1.55, color: "var(--cd-dim)" }}>{t("docsSub")}</p>
                {pdfsOf(s).length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {pdfsOf(s).map((f, i) => (
                      <button key={i} onClick={() => openStored(f.url)} className="cd-pdfrow">
                        <span className="cd-pdfb cd-disp" style={{ fontSize: 12, padding: 8 }}>PDF</span>
                        <span style={{ flex: 1, minWidth: 0, textAlign: "start", fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name || t("sessPdf")}</span>
                        <Download size={16} />
                      </button>
                    ))}
                  </div>
                )}
                {pdfsOf(s).length === 0 && (
                  <div className="cd-drop">
                    <span className="cd-pdfb cd-disp">PDF  +</span>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{t("docsNone")}</span>
                    <span style={{ fontSize: 11, color: "var(--cd-dim)" }}>{t("docsDrop")}</span>
                    {canManage && <button className="cd-red" onClick={() => startEditSession(s)}>+  {t("docsBtn")}</button>}
                    <span style={{ fontSize: 10, color: "var(--cd-dim)" }}>{t("docsAccepted")}</span>
                  </div>
                )}
                {canManage && pdfsOf(s).length > 0 && <div><button className="cd-red" onClick={() => startEditSession(s)}>+  {t("docsBtn")}</button></div>}
                <p style={{ margin: 0, fontSize: 11, lineHeight: 1.55, color: "var(--cd-dim)" }}>{x("docsHint")}</p>
              </div>
              <div className="cd-card">
                <h4 className="cd-disp">{t("practHeading")}</h4>
                <dl className="cd-pr" style={{ margin: 0, display: "flex", flexDirection: "column", gap: 18 }}>
                  <div><dt>{t("practCategory")}</dt><dd>{catLabel || current.teamCategory || "—"}</dd></div>
                  <div><dt>{t("practIntensity")}</dt><dd>{intLabel || "—"}</dd></div>
                  <div><dt>{t("practPlace")}</dt><dd>{metaPlace || "—"}</dd></div>
                  <div><dt>{t("practMaterial")}</dt><dd>{s.material || "—"}</dd></div>
                </dl>
              </div>
            </div>
          </div>
          <div className="cd-wrap" style={{ display: "flex", justifyContent: "flex-end", paddingTop: 20, paddingBottom: 24 }}>
            <button className="cd-btn sm" onClick={() => setOpenSession(null)}>{x("allSessionsBtn")}  <ArrowRight size={14} className="flip" /></button>
          </div>
          {Toast}
        </div>
      )
    }

    if (tab === "sessions" && openSession) return sessionDetail(openSession)

    const navCards: { key: "sessions" | "players" | "staff"; title: string; sub: string; icon: React.ReactNode }[] = [
      { key: "sessions", title: t("tabSessions"), sub: x("navSessionsSub"), icon: <Calendar {...IC} /> },
      { key: "players", title: x("navPlayers"), sub: x("navPlayersSub"), icon: <Users {...IC} /> },
      { key: "staff", title: t("tabStaff"), sub: x("navStaffSub"), icon: <Briefcase {...IC} /> },
    ]

    return (
      <div className="cd">
        <style>{CD_CSS}</style>
        <CdBar title={current.name} onBack={() => { setOpenSession(null); setView("list"); setCurrent(null) }} right={canManage ? (
          <button className="cd-btn" onClick={startEdit}><span className="cd-ico"><Pencil {...IC} /></span>{x("editCamp")}</button>) : undefined} />
        <div className="cd-wrap cd-head">
          <div className="cd-crumb" style={{ textTransform: "uppercase" }}>{x("crumbCamps")}  /  {current.location || current.name}</div>
          <div className="cd-title">
            <h2 className="cd-disp cd-ital" style={{ textTransform: "uppercase" }}>{current.name}</h2>
            <span className={`cd-chipb ${st.key === "live" ? "live" : ""}`}>{st.line}</span>
          </div>
          <div className="cd-dates">
            <span>{fmtCampRange(current) || current.startDate}</span>
            {place && <><span>•</span><span>{place}</span></>}
          </div>
          <div className="cd-actions">
            <button className="cd-btn" onClick={downloadConvocation}><span className="cd-ico"><Download {...IC} /></span>{t("pdf")}</button>
          </div>
        </div>

        <div className="cd-wrap cd-nav">
          {navCards.map(c => (
            <button key={c.key} className={`cd-navc ${tab === c.key ? "on" : ""}`} onClick={() => { setTab(c.key); setOpenSession(null) }}>
              <div className="top">
                <span className="cd-ico ico" style={tab === c.key ? undefined : { color: "var(--cd-dim)" }}>{c.icon}</span>
                {tab === c.key && <span className="lbl">{x("navActive")}</span>}
                <span className="cd-ico" style={{ color: tab === c.key ? "var(--cd-pink)" : "var(--cd-dim)" }}><ArrowRight {...IC} className="flip" /></span>
              </div>
              <div>
                <div className="t cd-disp">{c.title}</div>
                <div className="s">{c.sub}</div>
              </div>
            </button>
          ))}
        </div>

        {tab === "sessions" && (
          <div className="cd-wrap cd-prog">
            <div className="cd-ph">
              <div className="l">
                <h3 className="cd-disp">{t("tabSessions")}</h3>
                <p>{x("progSub")}</p>
              </div>
              {canManage && <button className="cd-red" onClick={() => startAddSession()}>+  {t("addSession")}</button>}
            </div>
            <div className="cd-filters">
              <span className="cd-btn sm" style={{ whiteSpace: "pre" }}>{x("allSessions")}  ·  {sessions.length}</span>
              <span style={{ fontSize: 12, color: "var(--cd-dim)", whiteSpace: "pre" }}>{x("sortAsc")}  ↓</span>
            </div>
            {sessions.length === 0 ? (
              <p style={{ margin: 0, textAlign: "center", padding: "32px 0", fontSize: 13, color: "var(--cd-dim)" }}>{t("noSessions")}</p>
            ) : (
              <div className="cd-list">
                {sessions.map((s, i) => {
                  const dp = dayParts(s.date)
                  const dur = minutesBetween(s.time, s.endTime)
                  const meta = [s.time ? `${s.time}${s.endTime ? ` – ${s.endTime}` : ""}` : "", dur > 0 ? `${dur} ${x("min")}` : "", s.place || current.location].filter(Boolean).join("  ·  ")
                  const tags = [s.intensity && intensityKey(s.intensity) ? `${t("practIntensity")} ${t(intensityKey(s.intensity)).toLowerCase()}` : "", pdfsOf(s).length > 0 ? (pdfsOf(s).length > 1 ? `${pdfsOf(s).length} PDF` : x("pdfAdded")) : x("pdfToAdd"), canManage && s.notes ? x("notesTag") : ""].filter(Boolean).join("    ·    ")
                  return (
                    <div key={s.id} className={`cd-sess ${i === nextIdx ? "hot" : ""}`}>
                      <div className="cd-date"><b className="cd-disp">{dp.d}</b><span>{dp.m}</span></div>
                      <div className="cd-sum">
                        <div className="h"><span className="n cd-disp">{s.title}</span><span className="k">/ {String(i + 1).padStart(2, "0")}</span></div>
                        {meta && <div className="m" style={{ whiteSpace: "pre-wrap" }}>{meta}</div>}
                        {s.description && <div className="d" style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{String(s.description).split("\n")[0]}</div>}
                        <div className="g" style={{ whiteSpace: "pre-wrap" }}>{tags}</div>
                      </div>
                      <button className="cd-btn sm" onClick={() => setOpenSession(s)}>{x("viewSession")}  <ArrowRight size={14} className="flip" /></button>
                    </div>
                  )
                })}
              </div>
            )}
            <div className="cd-guide"><b>PDF</b><span>{x("guide")}</span></div>
          </div>
        )}

        {tab === "players" && (
          <div className="cd-wrap cd-prog">
            <div className="cd-ph"><div className="l"><h3 className="cd-disp">{x("navPlayers")}</h3><p>{calledPlayers.length} {t("players")}</p></div>
              {canManage && <button className="cd-btn sm" onClick={startEdit}><Pencil size={14} /> {t("edit")}</button>}</div>
            {calledPlayers.length === 0 ? <p style={{ margin: 0, textAlign: "center", padding: "32px 0", fontSize: 13, color: "var(--cd-dim)" }}>{t("noSquad")}</p> : (
              <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fill,minmax(260px,1fr))" }}>
                {calledPlayers.map((m: any, i: number) => (
                  <div key={m.id} className="cd-sess" style={{ padding: 16, gap: 14 }}>
                    <div className="cd-date" style={{ width: 48, padding: 8 }}><b className="cd-disp" style={{ fontSize: 20 }}>{String(i + 1).padStart(2, "0")}</b></div>
                    <div className="cd-sum" style={{ gap: 2 }}>
                      <span className="cd-disp" style={{ fontSize: 19, lineHeight: 1.3 }}>{m.name}</span>
                      <span className="m" style={{ fontSize: 11, color: "var(--cd-dim)" }}>{[m.position, m.club].filter(Boolean).join("  ·  ") || "—"}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "staff" && (
          <div className="cd-wrap cd-prog">
            <div className="cd-ph"><div className="l"><h3 className="cd-disp">{t("tabStaff")}</h3><p>{calledStaff.length}</p></div>
              {canManage && <button className="cd-btn sm" onClick={startEdit}><Pencil size={14} /> {t("edit")}</button>}</div>
            {calledStaff.length === 0 ? <p style={{ margin: 0, textAlign: "center", padding: "32px 0", fontSize: 13, color: "var(--cd-dim)" }}>{t("empty")}</p> : (
              <div className="cd-list">
                {calledStaff.map((m: any) => (
                  <div key={m.id} className="cd-sess" style={{ padding: 16 }}>
                    <div className="cd-date" style={{ width: 48, padding: 8 }}><b className="cd-disp" style={{ fontSize: 20 }}>{(m.name || "?").charAt(0).toUpperCase()}</b></div>
                    <div className="cd-sum" style={{ gap: 2 }}>
                      <span className="cd-disp" style={{ fontSize: 19, lineHeight: 1.3 }}>{m.name}</span>
                      <span className="m" style={{ fontSize: 11, color: "var(--cd-dim)" }}>{staffRole(m.id) || m.position || m.role || ""}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="cd-wrap cd-foot">
          <span className="cd-disp" style={{ fontSize: 12, textTransform: "uppercase" }}>{current.name}</span>
          <span style={{ fontSize: 10, fontWeight: 600, textTransform: "uppercase" }}>{fmtCampRange(current)}</span>
        </div>
        {Toast}
      </div>
    )
  }

  // ─── SESSION ADD / EDIT (Figma design) ───
  if (view === "edit") {
    const sess: any = editingSession || { id: 0, date: "", time: "", title: "", description: "", pdfUrl: "", pdfName: "" }
    const upd = (patch: Partial<Session>) => setEditingSession(prev => prev ? { ...prev, ...patch } : null)
    const adding = isAddingSession || !sess.id
    const campRef: Stage | null = sessCtx === "draft" ? draft : current
    const setFlow = (i: number, patch: any) => setEditingSession(prev => { if (!prev) return prev; const flow = [...(prev.flow || [])]; flow[i] = { ...flow[i], ...patch }; return { ...prev, flow } })
    return (
      <div className="cd">
        <style>{CD_CSS}</style>
        <div className="cd-bar" style={{ paddingBlock: 18 }}>
          <button className="cd-iconbtn" onClick={cancelSession} aria-label={t("back")}><span className="cd-ico"><ChevronLeft {...IC} className="flip" /></span></button>
          <h1 className="cd-disp cd-ital">{campRef?.name || ""}</h1>
          <span className="cd-tiny" style={{ textTransform: "uppercase" }}>{x("staffSpace")}</span>
          <ThemeToggle className="p-2" />
        </div>
        <div className="cd-wrap" style={{ paddingTop: 30, paddingBottom: 28, display: "flex", flexDirection: "column", gap: 12 }}>
          <button className="cd-iconbtn" onClick={cancelSession} style={{ color: "var(--cd-dim)", fontSize: 12, whiteSpace: "pre" }}>←  {campRef?.name}  /  {t("tabSessions")}</button>
          <h2 className="cd-disp cd-ital" style={{ margin: 0, fontSize: 44, lineHeight: 1.2, textTransform: "uppercase" }}>{adding ? t("addSession") : t("editSession")}</h2>
          <p style={{ margin: 0, fontSize: 14, color: "var(--cd-dim)" }}>{x("formSub")}</p>
        </div>
        <div className="cd-wrap cd-ws" style={{ paddingBottom: 40 }}>
          <div className="main" style={{ flexBasis: 680 }}>
            <div className="cd-card f">
              <div className="cd-cardh"><h4 className="cd-disp">{t("infoHeading")}</h4><span style={{ fontSize: 10, color: "var(--cd-dim)" }}>{x("required")}</span></div>
              <div><label className="cd-lab">{t("infoTitle")} *</label><input id="cd-sess-title" className="cd-field" style={titleErr && !sess.title.trim() ? { borderColor: "var(--cd-red)" } : undefined} value={sess.title} placeholder={t("infoTitlePh")} onChange={e => { setTitleErr(false); upd({ title: e.target.value }) }} /></div>
              <div className="cd-fgrid">
                <div><label className="cd-lab">{t("infoDate")} *</label><input className="cd-field" type="date" value={sess.date} onChange={e => upd({ date: e.target.value })} /></div>
                <div><label className="cd-lab">{t("infoPlace")}</label><input className="cd-field" value={sess.place || ""} placeholder={campRef?.location || x("placePh")} onChange={e => upd({ place: e.target.value })} /></div>
              </div>
              {campRef?.startDate && <p className="cd-hint">{x("period", { a: fmtCampRange(campRef!) })}</p>}
              <div className="cd-fgrid">
                <div><label className="cd-lab">{t("infoStart")} *</label><input className="cd-field" type="time" value={sess.time} onChange={e => upd({ time: e.target.value })} /></div>
                <div><label className="cd-lab">{t("infoEnd")}</label><input className="cd-field" type="time" value={sess.endTime || ""} onChange={e => upd({ endTime: e.target.value })} /></div>
              </div>
              <div className="cd-fgrid">
                <div><label className="cd-lab">{t("infoCategory")}</label>
                  <select className="cd-field" value={sess.category || ""} onChange={e => upd({ category: e.target.value })}>
                    <option value="">{x("select")}</option>
                    <option value="tactical">{t("categoryTactical")}</option><option value="technical">{t("categoryTechnical")}</option>
                    <option value="physical">{t("categoryPhysical")}</option><option value="transition">{t("categoryTransition")}</option>
                    <option value="setPiece">{t("categorySetPiece")}</option>
                  </select></div>
                <div><label className="cd-lab">{t("infoIntensity")}</label>
                  <select className="cd-field" value={sess.intensity || ""} onChange={e => upd({ intensity: e.target.value })}>
                    <option value="">{x("select")}</option>
                    <option value="low">{t("intensityLow")}</option><option value="moderate">{t("intensityModerate")}</option><option value="high">{t("intensityHigh")}</option>
                  </select></div>
              </div>
            </div>

            <div className="cd-card f">
              <h4 className="cd-disp">{x("descObj")}</h4>
              <div><label className="cd-lab">{t("sessDescription")} *</label><textarea className="cd-field" style={{ minHeight: 125 }} value={sess.description} placeholder={t("descLabel")} onChange={e => upd({ description: e.target.value })} /></div>
              <p className="cd-hint">{x("descHint")}</p>
              <div><label className="cd-lab">{t("objHeading")}</label><textarea className="cd-field" style={{ minHeight: 85 }} value={sess.objectives || ""} placeholder={t("objLabel")} onChange={e => upd({ objectives: e.target.value })} /></div>
              <div><label className="cd-lab">{x("material")}</label><input className="cd-field" value={sess.material || ""} placeholder={x("materialPh")} onChange={e => upd({ material: e.target.value })} /></div>
            </div>

            <div className="cd-card f">
              <div className="cd-cardh"><h4 className="cd-disp">{t("flowHeading")}</h4><span style={{ fontSize: 9, fontWeight: 600, color: "var(--cd-dim)", textTransform: "uppercase" }}>{x("optional")}</span></div>
              <p style={{ margin: 0, fontSize: 12, color: "var(--cd-dim)", lineHeight: 1.45 }}>{x("flowSub")}</p>
              {(Array.isArray(sess.flow) ? sess.flow : []).map((row: any, i: number) => (
                <div key={i} className="cd-phase">
                  <span className="no">{String(i + 1).padStart(2, "0")}</span>
                  <input className="cd-field" style={{ width: 120, flex: "none" }} type="time" value={row.time || ""} onChange={e => setFlow(i, { time: e.target.value })} />
                  <input className="cd-field" style={{ flex: 1, minWidth: 0 }} value={row.label || ""} placeholder={t("flowRowLabelPh")} onChange={e => setFlow(i, { label: e.target.value })} />
                  <button type="button" aria-label={t("del")} className="cd-iconbtn" style={{ color: "var(--cd-pink)" }} onClick={() => setEditingSession(prev => prev ? { ...prev, flow: (prev.flow || []).filter((_: any, k: number) => k !== i) } : prev)}><Trash2 size={16} /></button>
                </div>
              ))}
              <div><button type="button" className="cd-btn sm" style={{ borderColor: "var(--cd-fline)", padding: 13 }} onClick={() => setEditingSession(prev => prev ? { ...prev, flow: [...(prev.flow || []), { time: "", label: "" }] } : prev)}>+  {t("flowAdd")}</button></div>
            </div>
          </div>

          <div className="side">
            <div className="cd-card f">
              <div className="cd-cardh"><h4 className="cd-disp">{t("docsHeading")}</h4><span style={{ fontSize: 9, fontWeight: 600, color: "var(--cd-dim)", textTransform: "uppercase" }}>{x("optional")}</span></div>
              <p style={{ margin: 0, fontSize: 12, lineHeight: 1.55, color: "var(--cd-dim)" }}>{t("docsSub")}</p>
              {pdfsOf(sess).length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {pdfsOf(sess).map((f, i) => (
                    <div key={i} className="cd-pdfrow" style={{ cursor: "default" }}>
                      <span className="cd-pdfb cd-disp" style={{ fontSize: 12, padding: 8 }}>PDF</span>
                      <button type="button" onClick={() => openStored(f.url)} style={{ flex: 1, minWidth: 0, background: "none", border: 0, color: "var(--cd-text)", textAlign: "start", fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name || t("sessPdf")}</button>
                      {canManage && <button type="button" aria-label={t("removePdf")} onClick={() => setEditingSession(prev => prev ? { ...prev, pdfs: pdfsOf(prev).filter((_, k) => k !== i) } : prev)} style={{ background: "none", border: 0, color: "var(--cd-pink)", display: "inline-flex" }}><X size={16} /></button>}
                    </div>
                  ))}
                </div>
              )}
              {canManage && (
                <div className="cd-drop" style={{ padding: 25 }}
                  onDragOver={e => e.preventDefault()}
                  onDrop={e => { e.preventDefault(); uploadSessionPdfs(Array.from(e.dataTransfer.files)) }}>
                  <span className="cd-pdfb cd-disp" style={{ fontSize: 17 }}>PDF  +</span>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{x("dropPdfs")}</span>
                  <span style={{ fontSize: 11, color: "var(--cd-dim)" }}>{x("or")}</span>
                  <label className="cd-btn sm" style={{ cursor: sessionBusy ? "default" : "pointer", padding: 14, opacity: sessionBusy ? .6 : 1 }}>
                    {sessionBusy ? t("saving") : x("browse")}
                    <input type="file" multiple accept="application/pdf" disabled={sessionBusy} style={{ display: "none" }} onChange={e => { const fl = Array.from(e.target.files || []); e.target.value = ""; uploadSessionPdfs(fl) }} />
                  </label>
                  <span style={{ fontSize: 10, color: "var(--cd-dim)" }}>{t("docsAccepted")}</span>
                </div>
              )}
              {pdfsOf(sess).length === 0 && <span style={{ fontSize: 11, color: "var(--cd-dim)" }}>{x("noDocSel")}</span>}
            </div>
            <div className="cd-card f">
              <h4 className="cd-disp" style={{ fontSize: 18 }}>{x("essential")}</h4>
              <p style={{ margin: 0, fontSize: 12, lineHeight: 1.55, color: "var(--cd-dim)" }}>{x("ess1")}</p>
              <p style={{ margin: 0, fontSize: 12, lineHeight: 1.55, color: "var(--cd-dim)" }}>{x("ess2")}</p>
            </div>
          </div>
        </div>
        <div className="cd-wrap cd-formbar">
          <p>{x("fillRequired")}</p>
          <button className="cd-btn sm" style={{ padding: 13 }} onClick={cancelSession}>{t("cancelSess")}</button>
          <button className="cd-red" style={{ padding: 13 }} disabled={sessionBusy || busy} onClick={saveSession}>{busy || sessionBusy ? t("saving") : (adding ? (lang === "fr" ? "Créer la séance" : lang === "ar" ? t("saveSess") : "Create session") : t("saveSess"))}</button>
        </div>
        {Toast}
      </div>
    )
  }

  // ─── EDIT / NEW CAMP (Figma style: info, players, staff, training sessions) ───
  if (view === "campEdit") {
    const clashWarnings = draft.players.flatMap(id => {
      const c = clashOf(id)
      const m = members.find(x => x.id === id)
      return c.length && m ? [t("clashWarn", { name: m.name, camps: c.map(x => x.name || "—").join(", ") })] : []
    })
    const staffPool = members.filter(m => m.name && (m.role || "").toUpperCase() !== "PLAYERS")
    const sq = pq.trim().toLowerCase()
    const staffVisible = staffPool.filter(m => !sq || `${m.name} ${m.position || ""} ${m.role || ""}`.toLowerCase().includes(sq))
    const toggleStaff = (id: number) => setDraft(d => ({
      ...d,
      staff: (d.staff || []).includes(id) ? d.staff.filter(v => v !== id) : [...(d.staff || []), id],
      staffRoles: (d.staff || []).includes(id) ? (d.staffRoles || []).filter(r => r.memberId !== id) : (d.staffRoles || []),
    }))
    const setStaffRole = (id: number, role: string) => setDraft(d => {
      const rest = (d.staffRoles || []).filter(r => r.memberId !== id)
      return { ...d, staffRoles: role ? [...rest, { memberId: id, role }] : rest }
    })
    const dSessions = [...(draft.program || [])].sort((a: any, b: any) => `${a.date || ""} ${a.time || ""}`.localeCompare(`${b.date || ""} ${b.time || ""}`))
    const back = () => setView(current ? "detail" : "list")
    const checkbox = (on: boolean) => (
      <span style={{ width: 20, height: 20, borderRadius: 5, border: `1px solid ${on ? "var(--cd-red)" : "var(--cd-fline)"}`, background: on ? "var(--cd-red)" : "transparent", color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none" }}>{on && <Check size={13} />}</span>
    )
    const listBox: React.CSSProperties = { maxHeight: 300, overflowY: "auto", border: "1px solid var(--cd-line)", borderRadius: 8, background: "var(--cd-field)" }
    const rowBtn: React.CSSProperties = { width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", background: "none", border: 0, borderBottom: "1px solid var(--cd-line)", color: "var(--cd-text)", textAlign: "start" }
    return (
      <div className="cd">
        <style>{CD_CSS}</style>
        <CdBar title={current ? current.name || t("edit") : t("newCamp")} onBack={back} />
        <div className="cd-wrap" style={{ paddingTop: 30, paddingBottom: 24, display: "flex", flexDirection: "column", gap: 10 }}>
          <h2 className="cd-disp cd-ital" style={{ margin: 0, fontSize: 44, lineHeight: 1.2, textTransform: "uppercase" }}>{current ? t("edit") : t("newCamp")}</h2>
          <p style={{ margin: 0, fontSize: 14, color: "var(--cd-dim)" }}>{x("campFormSub")}</p>
        </div>
        <div className="cd-wrap cd-ws" style={{ paddingBottom: 40 }}>
          <div className="main" style={{ flexBasis: 680 }}>
            <div className="cd-card f">
              <div className="cd-cardh"><h4 className="cd-disp">{x("campInfo")}</h4><span style={{ fontSize: 10, color: "var(--cd-dim)" }}>{x("required")}</span></div>
              <div><label className="cd-lab">{t("name")} *</label><input className="cd-field" value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></div>
              <div className="cd-fgrid">
                <div><label className="cd-lab">{t("start")} *</label><input className="cd-field" type="date" value={draft.startDate} onChange={e => setDraft({ ...draft, startDate: e.target.value, endDate: draft.endDate && draft.endDate >= e.target.value ? draft.endDate : e.target.value })} /></div>
                <div><label className="cd-lab">{t("end")}</label><input className="cd-field" type="date" min={draft.startDate || undefined} value={draft.endDate} onChange={e => setDraft({ ...draft, endDate: e.target.value })} /></div>
              </div>
              <div className="cd-fgrid">
                <div><label className="cd-lab">{t("place")}</label><input className="cd-field" value={draft.location} onChange={e => setDraft({ ...draft, location: e.target.value })} /></div>
                <div><label className="cd-lab">{t("country")}</label><input className="cd-field" value={draft.country} onChange={e => setDraft({ ...draft, country: e.target.value })} /></div>
              </div>
              <button type="button" onClick={() => setMore(v => !v)} style={{ background: "none", border: 0, color: "var(--cd-dim)", fontSize: 12, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 6, alignSelf: "flex-start" }}>
                <ChevronDown size={14} style={{ transform: more ? "rotate(180deg)" : undefined }} />{t("more")}
              </button>
              {more && (
                <>
                  <div><label className="cd-lab">{t("hotel")}</label><input className="cd-field" value={draft.hotel} onChange={e => setDraft({ ...draft, hotel: e.target.value })} /></div>
                  <div className="cd-fgrid">
                    <div><label className="cd-lab">{t("arrival")}</label><input className="cd-field" type="date" value={draft.arrivalDate} onChange={e => setDraft({ ...draft, arrivalDate: e.target.value })} /></div>
                    <div><label className="cd-lab">{t("departure")}</label><input className="cd-field" type="date" value={draft.departureDate} onChange={e => setDraft({ ...draft, departureDate: e.target.value })} /></div>
                  </div>
                  {current && <p className="cd-hint">{t("kept")}</p>}
                </>
              )}
            </div>

            <div className="cd-card f">
              <div className="cd-cardh"><h4 className="cd-disp">{t("squad")}</h4><span style={{ fontSize: 11, fontWeight: 600, color: "var(--cd-dim)" }}>{t("selected", { n: draft.players.length })}</span></div>
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <input className="cd-field" style={{ flex: 1 }} value={pq} onChange={e => setPq(e.target.value)} placeholder={t("searchPlayers")} />
                <button type="button" className="cd-btn sm" onClick={() => setDraft(d => ({ ...d, players: Array.from(new Set([...d.players, ...visiblePlayers.map(m => m.id)])) }))}>{t("all")}</button>
                <button type="button" className="cd-btn sm" onClick={() => setDraft(d => ({ ...d, players: [] }))}>{t("clear")}</button>
              </div>
              <div style={listBox}>
                {visiblePlayers.map(m => {
                  const on = draft.players.includes(m.id)
                  const clash = on && clashOf(m.id).length > 0
                  return (
                    <button key={m.id} type="button" onClick={() => togglePlayer(m.id)} style={rowBtn}>
                      {checkbox(on)}
                      <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.name}</span>
                      {clash && <span style={{ fontSize: 11, fontWeight: 700, color: "var(--cd-pink)" }}>!</span>}
                      <span style={{ fontSize: 10, color: "var(--cd-dim)", textTransform: "uppercase" }}>{m.position || ""}</span>
                    </button>
                  )
                })}
              </div>
              {clashWarnings.length > 0 && (
                <div style={{ padding: 12, borderRadius: 8, background: "var(--cd-act)", border: "1px solid var(--cd-red)", display: "flex", flexDirection: "column", gap: 4 }}>
                  {clashWarnings.map(w => <p key={w} style={{ margin: 0, fontSize: 11, fontWeight: 600, color: "var(--cd-pink)" }}>{w}</p>)}
                </div>
              )}
            </div>

            <div className="cd-card f">
              <div className="cd-cardh"><h4 className="cd-disp">{t("tabStaff")}</h4><span style={{ fontSize: 11, fontWeight: 600, color: "var(--cd-dim)" }}>{t("selected", { n: (draft.staff || []).length })}</span></div>
              <p style={{ margin: 0, fontSize: 12, color: "var(--cd-dim)", lineHeight: 1.45 }}>{x("staffSub")}</p>
              {staffPool.length === 0 ? <p style={{ margin: 0, fontSize: 12, color: "var(--cd-dim)" }}>{x("noStaffMembers")}</p> : (
                <div style={listBox}>
                  {staffVisible.map(m => {
                    const on = (draft.staff || []).includes(m.id)
                    const role = (draft.staffRoles || []).find(r => r.memberId === m.id)?.role || ""
                    return (
                      <div key={m.id} style={{ ...rowBtn, cursor: "default" }}>
                        <button type="button" onClick={() => toggleStaff(m.id)} style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 0, background: "none", border: 0, color: "var(--cd-text)", textAlign: "start", padding: 0 }}>
                          {checkbox(on)}
                          <span style={{ minWidth: 0 }}>
                            <span style={{ display: "block", fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.name}</span>
                            <span style={{ display: "block", fontSize: 10, color: "var(--cd-dim)" }}>{m.position || m.role || ""}</span>
                          </span>
                        </button>
                        {on && <input className="cd-field" style={{ width: 170, padding: 8, fontSize: 12 }} value={role} placeholder={x("staffRolePh")} onChange={e => setStaffRole(m.id, e.target.value)} />}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="cd-card f">
              <div className="cd-cardh"><h4 className="cd-disp">{t("tabSessions")}</h4><span style={{ fontSize: 11, fontWeight: 600, color: "var(--cd-dim)" }}>{dSessions.length}</span></div>
              <p style={{ margin: 0, fontSize: 12, color: "var(--cd-dim)", lineHeight: 1.45 }}>{x("sessionsSub")}</p>
              {dSessions.map((s: any, i: number) => {
                const dp = dayParts(s.date)
                return (
                  <div key={s.id} className="cd-sess" style={{ padding: 14, gap: 14 }}>
                    <div className="cd-date" style={{ width: 52, padding: 8 }}><b className="cd-disp" style={{ fontSize: 22 }}>{dp.d}</b><span>{dp.m}</span></div>
                    <div className="cd-sum" style={{ gap: 2 }}>
                      <div className="h"><span className="n cd-disp" style={{ fontSize: 19 }}>{s.title || "—"}</span><span className="k">/ {String(i + 1).padStart(2, "0")}</span></div>
                      <div className="m">{[s.time ? `${s.time}${s.endTime ? ` – ${s.endTime}` : ""}` : "", s.place].filter(Boolean).join("  ·  ")}</div>
                    </div>
                    <button type="button" className="cd-btn sm" onClick={() => startEditSession(s, "draft")}><Pencil size={14} /></button>
                    <button type="button" className="cd-btn sm" style={{ color: "var(--cd-pink)" }} onClick={() => deleteSession(s.id, "draft")}><Trash2 size={14} /></button>
                  </div>
                )
              })}
              <div><button type="button" className="cd-red" onClick={() => startAddSession("draft")}>+  {t("addSession")}</button></div>
            </div>
          </div>
        </div>
        <div className="cd-wrap cd-formbar">
          <p>{x("required")}</p>
          {current?.id && onDelete && <button type="button" className="cd-btn sm" style={{ color: "var(--cd-pink)", padding: 13 }} disabled={busy} onClick={remove}>{t("del")}</button>}
          <button type="button" className="cd-btn sm" style={{ padding: 13 }} onClick={back}>{t("cancel")}</button>
          <button type="button" className="cd-red" style={{ padding: 13 }} disabled={busy} onClick={save}>{busy ? t("saving") : current ? t("save") : x("createCamp")}</button>
        </div>
        {Toast}
      </div>
    )
  }
}
