import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  FileText,
  Mail,
  MapPin,
  Phone,
  Users,
  X,
  Menu,
} from 'lucide-react';
import { SchoolCrest } from './SchoolCrest.tsx';
import {
  CLASS_LEVELS,
  DEPARTMENTS,
  KATSINA_LGAS,
  NIGERIAN_STATES,
  SCHOOL_ASSETS,
  formatDate,
} from '../lib/constants.ts';
import type { AcademicSession, AcademicTerm, SchoolSettings, SubjectItem } from '../types.ts';

interface PublicOverview {
  settings: SchoolSettings | null;
  currentSession: AcademicSession | null;
  currentTerm: AcademicTerm | null;
  stats: {
    activeStudents: number;
    teachingStaff: number;
    subjectsOffered: number;
    classStreams: number;
  };
  announcements: Array<{
    id: number;
    title: string;
    content: string;
    category: string;
    publishedAt: string;
  }>;
  events: Array<{
    id: number;
    title: string;
    description: string | null;
    eventDate: string;
    startTime: string | null;
    location: string | null;
    category: string;
  }>;
  subjects: SubjectItem[];
  staffDirectory: Array<{
    id: number;
    firstName: string;
    lastName: string;
    department: string;
    designation: string;
    qualification: string;
    passportUrl: string | null;
  }>;
  documents: Array<{
    id: number;
    title: string;
    category: string;
    fileName: string;
    createdAt: string;
  }>;
}

interface PublicWebsiteProps {
  isAuthenticated: boolean;
  onOpenPortal: () => void;
  onSignIn: () => void;
}

function ImageWithFallback({
  src,
  alt,
  className = '',
  label,
}: {
  src: string;
  alt: string;
  className?: string;
  label: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-[#0B2347] text-white/80 font-serif text-sm px-6 text-center ${className}`}
      >
        {label}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function PublicWebsite({
  isAuthenticated,
  onOpenPortal,
  onSignIn,
}: PublicWebsiteProps) {
  const [data, setData] = useState<PublicOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedDept, setSelectedDept] = useState<string>('All');
  const [showAdmissionModal, setShowAdmissionModal] = useState(false);

  const [form, setForm] = useState({
    firstName: '',
    middleName: '',
    lastName: '',
    gender: 'Male',
    dateOfBirth: '',
    stateOfOrigin: 'Katsina',
    lga: 'Kurfi',
    address: '',
    previousSchool: '',
    targetLevel: 'JSS 1',
    guardianName: '',
    guardianPhone: '',
    guardianEmail: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<{
    type: 'success' | 'error';
    text: string;
    appNo?: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/public/overview')
      .then((res) => res.json())
      .then((json: PublicOverview) => {
        if (active) setData(json);
      })
      .catch(() => {
        if (active) setData(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const schoolName =
    data?.settings?.schoolName || 'Government Pilot Secondary School Kurfi';
  const filteredSubjects =
    selectedDept === 'All'
      ? data?.subjects ?? []
      : (data?.subjects ?? []).filter((s) => s.department === selectedDept);

  async function handleAdmissionSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setSubmitMessage(null);
    try {
      const res = await fetch('/api/public/admissions/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        setSubmitMessage({
          type: 'error',
          text: json.error || 'Could not submit application. Check all fields.',
        });
      } else {
        setSubmitMessage({
          type: 'success',
          text: 'Your admission application has been submitted to the Admissions Office.',
          appNo: json.application.applicationNumber,
        });
        setForm({
          firstName: '',
          middleName: '',
          lastName: '',
          gender: 'Male',
          dateOfBirth: '',
          stateOfOrigin: 'Katsina',
          lga: 'Kurfi',
          address: '',
          previousSchool: '',
          targetLevel: 'JSS 1',
          guardianName: '',
          guardianPhone: '',
          guardianEmail: '',
        });
      }
    } catch {
      setSubmitMessage({
        type: 'error',
        text: 'Network error. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAFBFD] text-slate-900">
      {/* Top Bar Contract: 3 zones, gap-8, single-line controls */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#home"
            className="flex items-center gap-2.5 text-lg font-serif font-semibold text-[#0B2347] whitespace-nowrap shrink-0"
          >
            <SchoolCrest src={data?.settings?.logoUrl} size="sm" />
            <span>GPSS Kurfi</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#about" className="hover:text-[#0B2347] transition-colors whitespace-nowrap shrink-0">
              About
            </a>
            <a href="#academics" className="hover:text-[#0B2347] transition-colors whitespace-nowrap shrink-0">
              Academics
            </a>
            <a href="#admissions" className="hover:text-[#0B2347] transition-colors whitespace-nowrap shrink-0">
              Admissions
            </a>
            <a href="#news" className="hover:text-[#0B2347] transition-colors whitespace-nowrap shrink-0">
              News
            </a>
            <a href="#contact" className="hover:text-[#0B2347] transition-colors whitespace-nowrap shrink-0">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={isAuthenticated ? onOpenPortal : onSignIn}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0B2347] rounded-md hover:bg-[#123363] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthenticated ? 'Open Portal' : 'Portal Sign In'}
            </button>
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-md"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-t border-slate-200 px-5 py-4 flex flex-col gap-3 text-sm font-medium text-slate-700">
            <a href="#about" onClick={() => setMobileMenuOpen(false)}>About</a>
            <a href="#academics" onClick={() => setMobileMenuOpen(false)}>Academics</a>
            <a href="#admissions" onClick={() => setMobileMenuOpen(false)}>Admissions</a>
            <a href="#news" onClick={() => setMobileMenuOpen(false)}>News</a>
            <a href="#gallery" onClick={() => setMobileMenuOpen(false)}>Gallery</a>
            <a href="#contact" onClick={() => setMobileMenuOpen(false)}>Contact</a>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section id="home" className="relative bg-[#071731] text-white overflow-hidden">
        <div className="absolute inset-0">
          <ImageWithFallback
            src={SCHOOL_ASSETS.campusHero}
            alt="Government Pilot Secondary School Kurfi campus grounds"
            label="Government Pilot Secondary School Kurfi"
            className="w-full h-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#071731] via-[#071731]/75 to-[#071731]/40" />
        </div>

        <div className="relative max-w-7xl mx-auto px-5 sm:px-8 py-20 lg:py-28">
          <div className="max-w-3xl">
            <p className="text-xs font-medium tracking-widest uppercase text-[#CFA847] mb-4">
              {data?.settings?.location || 'Kurfi, Katsina State, Nigeria'}
              <span className="mx-2 text-white/40" aria-hidden="true">·</span>
              Est. {data?.settings?.foundedYear || 1976}
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-semibold leading-tight text-white">
              {schoolName}
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-200 leading-relaxed max-w-2xl">
              {data?.settings?.motto || 'Knowledge, Discipline & Service'}. A public
              institution dedicated to academic distinction across Junior and Senior
              Secondary education, moral integrity, and service to Katsina State.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                onClick={isAuthenticated ? onOpenPortal : onSignIn}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-[#B88F2D] text-[#071731] rounded-md hover:bg-[#CFA847] transition-colors cursor-pointer"
              >
                {isAuthenticated ? 'Go to Management Portal' : 'Access School Portal'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => setShowAdmissionModal(true)}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium border border-white/30 text-white rounded-md hover:bg-white/10 transition-colors cursor-pointer"
              >
                Apply for Admission
              </button>
            </div>
          </div>
        </div>

        {/* Live operational metrics strip pulled strictly from PostgreSQL */}
        <div className="relative border-t border-white/15 bg-[#0B2347]/80 backdrop-blur-sm">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 py-5 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-xs text-slate-300">Active Academic Session</p>
              <p className="mt-1 font-mono text-lg font-medium text-white tabular-nums">
                {loading ? '—' : data?.currentSession?.name || 'Not configured'}
              </p>
              <p className="text-xs text-[#CFA847] mt-0.5">
                {data?.currentTerm?.name || 'First Term'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-300">Registered Students</p>
              <p className="mt-1 font-mono text-2xl font-medium text-white tabular-nums">
                {loading ? '—' : data?.stats.activeStudents ?? 0}
              </p>
              <p className="text-xs text-slate-400 mt-0.5">Live database enrollment</p>
            </div>
            <div>
              <p className="text-xs text-slate-300">Teaching Staff</p>
              <p className="mt-1 font-mono text-2xl font-medium text-white tabular-nums">
                {loading ? '—' : data?.stats.teachingStaff ?? 0}
              </p>
              <p className="text-xs text-slate-400 mt-0.5">Across 6 departments</p>
            </div>
            <div>
              <p className="text-xs text-slate-300">Subjects &amp; Streams</p>
              <p className="mt-1 font-mono text-2xl font-medium text-white tabular-nums">
                {loading
                  ? '—'
                  : `${data?.stats.subjectsOffered ?? 0} / ${data?.stats.classStreams ?? 0}`}
              </p>
              <p className="text-xs text-slate-400 mt-0.5">Junior &amp; Senior levels</p>
            </div>
          </div>
        </div>
      </section>

      {/* About, History, Mission & Vision */}
      <section id="about" className="max-w-7xl mx-auto px-5 sm:px-8 py-20">
        <div className="grid lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-7 space-y-6">
            <div>
              <p className="text-xs font-medium tracking-widest uppercase text-[#9E7823]">
                About the School
              </p>
              <h2 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#0B2347]">
                Forming disciplined scholars for Kurfi and beyond
              </h2>
            </div>
            <p className="text-slate-600 leading-relaxed max-w-prose">
              Government Pilot Secondary School Kurfi stands as a flagship public
              secondary school in Kurfi Local Government Area of Katsina State. Since
              its establishment, the school has guided generations of students through
              both Junior Secondary (JSS 1–3) and Senior Secondary (SS 1–3) tracks in
              preparation for BECE, WAEC, and NECO examinations.
            </p>
            <div className="pt-4 border-t border-slate-200 grid sm:grid-cols-2 gap-8">
              <div>
                <h3 className="font-serif text-xl font-semibold text-[#0B2347]">
                  Our Mission
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  To deliver rigorous, inclusive secondary education grounded in
                  scientific inquiry, civic responsibility, sound moral character, and
                  transparent academic administration.
                </p>
              </div>
              <div>
                <h3 className="font-serif text-xl font-semibold text-[#0B2347]">
                  Our Vision
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  To be Katsina State&apos;s model government secondary institution
                  producing principled leaders, skilled professionals, and lifelong
                  learners.
                </p>
              </div>
            </div>
            <div className="pt-4 border-t border-slate-200">
              <h3 className="font-serif text-xl font-semibold text-[#0B2347]">
                School History
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-prose">
                Founded to expand quality pilot secondary education within Kurfi and
                neighboring communities, the school has continuously evolved its
                science laboratories, library collections, sporting grounds, and now
                a unified digital academic record system safeguarding every student&apos;s
                history from admission to graduation.
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-5">
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white flex-1 min-h-[280px]">
              <ImageWithFallback
                src={SCHOOL_ASSETS.library}
                alt="GPSS Kurfi School Library"
                label="School Library"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 rounded-lg border border-slate-200 bg-white">
              <p className="text-xs text-slate-500">Office of the Principal</p>
              <p className="mt-1 font-serif text-lg font-semibold text-[#0B2347]">
                {data?.settings?.principalName || 'Principal'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {schoolName} · {data?.settings?.location || 'Kurfi, Katsina State'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Academics & Departments */}
      <section id="academics" className="bg-white border-y border-slate-200 py-20">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-slate-200">
            <div>
              <p className="text-xs font-medium tracking-widest uppercase text-[#9E7823]">
                Academics &amp; Departments
              </p>
              <h2 className="mt-2 font-serif text-3xl font-semibold text-[#0B2347]">
                Curriculum built for excellence
              </h2>
            </div>

            <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-md">
              {['All', ...DEPARTMENTS].map((dept) => (
                <button
                  key={dept}
                  onClick={() => setSelectedDept(dept)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    selectedDept === dept
                      ? 'bg-[#0B2347] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {dept}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredSubjects.map((sub) => (
              <div
                key={sub.id}
                className="p-4 rounded-md border border-slate-200 bg-[#FAFBFD] flex flex-col justify-between"
              >
                <div>
                  <p className="text-xs font-mono text-[#9E7823] tabular-nums">
                    {sub.code}
                    <span className="mx-1.5 text-slate-300">·</span>
                    {sub.section}
                  </p>
                  <h3 className="mt-1.5 text-sm font-semibold text-[#0B2347]">
                    {sub.name}
                  </h3>
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  {sub.department}
                  <span className="mx-1.5 text-slate-300">·</span>
                  {sub.isCore ? 'Core' : 'Elective'}
                </p>
              </div>
            ))}
            {!loading && filteredSubjects.length === 0 && (
              <p className="col-span-full text-sm text-slate-500 py-6">
                No subjects configured in this department yet.
              </p>
            )}
          </div>

          {/* Teaching Staff Directory (live from DB, non-sensitive public fields only) */}
          <div className="mt-16 pt-12 border-t border-slate-200">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="font-serif text-2xl font-semibold text-[#0B2347]">
                  Teaching Staff Directory
                </h3>
                <p className="text-sm text-slate-500 mt-1">
                  Faculty records maintained by School Administration
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {data?.staffDirectory.length ?? 0} Active Listed
              </span>
            </div>

            {data?.staffDirectory && data.staffDirectory.length > 0 ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {data.staffDirectory.map((member) => (
                  <div
                    key={member.id}
                    className="p-4 rounded-md border border-slate-200 bg-white flex items-center gap-3.5"
                  >
                    {member.passportUrl ? (
                      <img
                        src={member.passportUrl}
                        alt={`${member.firstName} ${member.lastName}`}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-[#0B2347] text-white font-serif font-semibold flex items-center justify-center shrink-0">
                        {member.firstName[0]}
                        {member.lastName[0]}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0B2347] truncate">
                        {member.firstName} {member.lastName}
                      </p>
                      <p className="text-xs text-slate-600 truncate">
                        {member.designation}
                      </p>
                      <p className="text-xs text-slate-400 truncate">
                        {member.department} · {member.qualification}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 rounded-md border border-dashed border-slate-300 bg-slate-50 text-center">
                <Users className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                <p className="text-sm text-slate-600">
                  Teaching staff profiles will appear here automatically once registered
                  by Administration in the Staff Portal.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Admissions */}
      <section id="admissions" className="max-w-7xl mx-auto px-5 sm:px-8 py-20">
        <div className="rounded-lg bg-[#0B2347] text-white overflow-hidden grid lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-8 sm:p-12 flex flex-col justify-center">
            <p className="text-xs font-medium tracking-widest uppercase text-[#CFA847]">
              Admissions Office
            </p>
            <h2 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-white">
              Join Government Pilot Secondary School Kurfi
            </h2>
            <p className="mt-4 text-sm sm:text-base text-slate-200 leading-relaxed max-w-xl">
              Applications are accepted for Junior Secondary (JSS 1–3) and Senior
              Secondary (SS 1–3 Science &amp; Arts streams). Submitted applications go
              directly to the school database for review and enrollment by the
              Admissions Office.
            </p>
            <div className="mt-6 grid sm:grid-cols-3 gap-4 text-xs text-slate-200 border-t border-white/15 pt-6">
              <div>
                <p className="font-semibold text-[#CFA847]">01. Submit Form</p>
                <p className="mt-1 text-slate-300">Complete student and guardian details online.</p>
              </div>
              <div>
                <p className="font-semibold text-[#CFA847]">02. Screening</p>
                <p className="mt-1 text-slate-300">Admissions review &amp; placement assessment.</p>
              </div>
              <div>
                <p className="font-semibold text-[#CFA847]">03. Enrollment</p>
                <p className="mt-1 text-slate-300">Receive official Admission Number &amp; portal access.</p>
              </div>
            </div>
            <div className="mt-8">
              <button
                onClick={() => setShowAdmissionModal(true)}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-[#B88F2D] text-[#071731] rounded-md hover:bg-[#CFA847] transition-colors cursor-pointer"
              >
                Start Admission Application
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="lg:col-span-5 min-h-[260px]">
            <ImageWithFallback
              src={SCHOOL_ASSETS.scienceLab}
              alt="GPSS Kurfi Science Laboratory"
              label="Science Laboratory"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* News, Events & Gallery */}
      <section id="news" className="bg-white border-t border-slate-200 py-20">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="grid lg:grid-cols-12 gap-12">
            <div className="lg:col-span-7">
              <p className="text-xs font-medium tracking-widest uppercase text-[#9E7823]">
                News &amp; Announcements
              </p>
              <h2 className="mt-2 font-serif text-3xl font-semibold text-[#0B2347] mb-6">
                Latest notices from management
              </h2>
              <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
                {(data?.announcements ?? []).map((item) => (
                  <article key={item.id} className="py-5">
                    <p className="text-xs text-slate-500">
                      {item.category}
                      <span className="mx-2 text-slate-300">·</span>
                      {formatDate(item.publishedAt)}
                    </p>
                    <h3 className="mt-1.5 font-serif text-lg font-semibold text-[#0B2347]">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                      {item.content}
                    </p>
                  </article>
                ))}
                {!loading && (!data?.announcements || data.announcements.length === 0) && (
                  <p className="py-8 text-sm text-slate-500">No announcements published yet.</p>
                )}
              </div>
            </div>

            <div className="lg:col-span-5">
              <p className="text-xs font-medium tracking-widest uppercase text-[#9E7823]">
                School Calendar
              </p>
              <h2 className="mt-2 font-serif text-3xl font-semibold text-[#0B2347] mb-6">
                Upcoming events
              </h2>
              <div className="space-y-4">
                {(data?.events ?? []).map((ev) => (
                  <div
                    key={ev.id}
                    className="p-4 rounded-md border border-slate-200 bg-[#FAFBFD]"
                  >
                    <div className="flex items-center gap-2 text-xs font-mono text-[#9E7823] tabular-nums">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{formatDate(ev.eventDate)}</span>
                      {ev.startTime && <span>· {ev.startTime}</span>}
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-[#0B2347]">
                      {ev.title}
                    </h3>
                    {ev.description && (
                      <p className="mt-1 text-xs text-slate-600">{ev.description}</p>
                    )}
                    {ev.location && (
                      <p className="mt-2 text-xs text-slate-500 flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {ev.location}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {data?.documents && data.documents.length > 0 && (
                <div className="mt-8 pt-6 border-t border-slate-200">
                  <h3 className="text-sm font-semibold text-[#0B2347] mb-3">
                    Public Circulars &amp; Forms
                  </h3>
                  <ul className="space-y-2">
                    {data.documents.map((doc) => (
                      <li
                        key={doc.id}
                        className="flex items-center gap-2 text-xs text-slate-600"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#9E7823]" />
                        <span>{doc.title}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Campus Gallery */}
          <div id="gallery" className="mt-20 pt-14 border-t border-slate-200">
            <div className="mb-8">
              <p className="text-xs font-medium tracking-widest uppercase text-[#9E7823]">
                Campus Gallery
              </p>
              <h2 className="mt-2 font-serif text-3xl font-semibold text-[#0B2347]">
                Learning environment in Kurfi
              </h2>
            </div>
            <div className="grid md:grid-cols-3 gap-6">
              {[
                {
                  src: SCHOOL_ASSETS.campusHero,
                  title: 'Main Academic Courtyard',
                  caption: 'Administrative & classroom blocks',
                },
                {
                  src: SCHOOL_ASSETS.scienceLab,
                  title: 'Science Laboratories',
                  caption: 'Physics, Chemistry & Biology practicals',
                },
                {
                  src: SCHOOL_ASSETS.courtyard,
                  title: 'Assembly & Sports Grounds',
                  caption: 'Morning assembly and inter-house athletics',
                },
              ].map((item) => (
                <figure key={item.title} className="overflow-hidden rounded-md border border-slate-200 bg-white">
                  <div className="aspect-[4/3] overflow-hidden">
                    <ImageWithFallback
                      src={item.src}
                      alt={item.title}
                      label={item.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <figcaption className="p-4">
                    <p className="text-sm font-semibold text-[#0B2347]">{item.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{item.caption}</p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Contact & Footer */}
      <footer id="contact" className="bg-[#071731] text-slate-300 border-t border-white/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-16 grid md:grid-cols-12 gap-10">
          <div className="md:col-span-5">
            <div className="flex items-center gap-3">
              <SchoolCrest src={data?.settings?.logoUrl} size="md" />
              <div>
                <p className="font-serif text-lg font-semibold text-white">
                  {schoolName}
                </p>
                <p className="text-xs text-[#CFA847]">
                  {data?.settings?.motto || 'Knowledge, Discipline & Service'}
                </p>
              </div>
            </div>
            <p className="mt-4 text-sm text-slate-400 leading-relaxed max-w-sm">
              Dedicated to disciplined scholarship, moral excellence, and transparent
              digital school administration across Katsina State.
            </p>
          </div>

          <div className="md:col-span-4 space-y-3 text-sm">
            <p className="font-semibold text-white">Contact Information</p>
            <p className="flex items-start gap-2 text-slate-300">
              <MapPin className="w-4 h-4 text-[#CFA847] mt-0.5 shrink-0" />
              <span>
                {data?.settings?.address ||
                  'Along Dutsin-Ma Road, Kurfi LGA, Katsina State, Nigeria'}
              </span>
            </p>
            <p className="flex items-center gap-2 text-slate-300">
              <Phone className="w-4 h-4 text-[#CFA847] shrink-0" />
              <span className="font-mono text-xs">
                {data?.settings?.phone || '+234 (0) 803 000 0000'}
              </span>
            </p>
            <p className="flex items-center gap-2 text-slate-300">
              <Mail className="w-4 h-4 text-[#CFA847] shrink-0" />
              <span>{data?.settings?.email || 'info@gpsskurfi.edu.ng'}</span>
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-sm">
            <p className="font-semibold text-white">Unified Portals</p>
            <button
              onClick={isAuthenticated ? onOpenPortal : onSignIn}
              className="block text-left text-slate-300 hover:text-[#CFA847] transition-colors cursor-pointer"
            >
              Administration Portal
            </button>
            <button
              onClick={isAuthenticated ? onOpenPortal : onSignIn}
              className="block text-left text-slate-300 hover:text-[#CFA847] transition-colors cursor-pointer"
            >
              Staff &amp; Teacher Portal
            </button>
            <button
              onClick={isAuthenticated ? onOpenPortal : onSignIn}
              className="block text-left text-slate-300 hover:text-[#CFA847] transition-colors cursor-pointer"
            >
              Student Results Portal
            </button>
            <button
              onClick={isAuthenticated ? onOpenPortal : onSignIn}
              className="block text-left text-slate-300 hover:text-[#CFA847] transition-colors cursor-pointer"
            >
              Parent &amp; Guardian Portal
            </button>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              © {new Date().getFullYear()} {schoolName}. All rights reserved.
            </span>
            <span className="flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-[#CFA847]" />
              Kurfi, Katsina State, Nigeria
            </span>
          </div>
        </div>
      </footer>

      {/* Online Admission Application Modal */}
      {showAdmissionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-serif text-xl font-semibold text-[#0B2347]">
                  Admission Application
                </h3>
                <p className="text-xs text-slate-500">
                  Submitted directly to the Admissions Office database
                </p>
              </div>
              <button
                onClick={() => {
                  setShowAdmissionModal(false);
                  setSubmitMessage(null);
                }}
                className="p-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAdmissionSubmit} className="p-6 space-y-4">
              {submitMessage && (
                <div
                  className={`p-4 rounded-md text-sm flex items-start gap-2.5 ${
                    submitMessage.type === 'success'
                      ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                      : 'bg-red-50 text-red-900 border border-red-200'
                  }`}
                >
                  {submitMessage.type === 'success' && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p>{submitMessage.text}</p>
                    {submitMessage.appNo && (
                      <p className="mt-1 font-mono font-semibold text-xs">
                        Application Reference: {submitMessage.appNo}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    First Name *
                  </label>
                  <input
                    required
                    value={form.firstName}
                    onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0B2347]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Middle Name
                  </label>
                  <input
                    value={form.middleName}
                    onChange={(e) => setForm({ ...form, middleName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0B2347]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Last Name *
                  </label>
                  <input
                    required
                    value={form.lastName}
                    onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0B2347]"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Gender *
                  </label>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Date of Birth *
                  </label>
                  <input
                    required
                    type="date"
                    value={form.dateOfBirth}
                    onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Class Applying For *
                  </label>
                  <select
                    value={form.targetLevel}
                    onChange={(e) => setForm({ ...form, targetLevel: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  >
                    {CLASS_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    State of Origin *
                  </label>
                  <select
                    value={form.stateOfOrigin}
                    onChange={(e) => setForm({ ...form, stateOfOrigin: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  >
                    {NIGERIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Local Government Area (LGA) *
                  </label>
                  {form.stateOfOrigin === 'Katsina' ? (
                    <select
                      value={form.lga}
                      onChange={(e) => setForm({ ...form, lga: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    >
                      {KATSINA_LGAS.map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      required
                      value={form.lga}
                      onChange={(e) => setForm({ ...form, lga: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Residential Address *
                </label>
                <input
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Previous School Attended
                  </label>
                  <input
                    value={form.previousSchool}
                    onChange={(e) => setForm({ ...form, previousSchool: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Parent / Guardian Full Name *
                  </label>
                  <input
                    required
                    value={form.guardianName}
                    onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Guardian Phone *
                  </label>
                  <input
                    required
                    value={form.guardianPhone}
                    onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
                    placeholder="080..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Guardian Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={form.guardianEmail}
                    onChange={(e) => setForm({ ...form, guardianEmail: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAdmissionModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0B2347] rounded-md hover:bg-[#123363] disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Submitting...' : 'Submit Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
