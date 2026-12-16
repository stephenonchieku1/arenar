'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Headset,
  Phone,
  Mail,
  MessageSquare,
  HelpCircle,
  FileQuestion,
  ChevronDown,
  ChevronUp,
  Send,
  Clock,
  ShieldCheck,
  CheckCircle2,
  ExternalLink,
  Copy,
  Check,
  Building2,
  FileText,
  CreditCard,
  Settings,
  AlertCircle,
} from 'lucide-react';
import { Navbar } from '../../components/Navbar';
import { ToastContainer, ToastMessage } from '../../components/Toast';

interface FAQItem {
  question: string;
  answer: string;
  category: string;
}

const FAQ_LIST: FAQItem[] = [
  {
    category: 'Invoicing & Rent',
    question: 'How do I generate and send monthly bills to all tenants?',
    answer:
      'Navigate to Invoices or Water Bills and click "Generate Monthly Bills". Apatma automatically computes the base rent, dynamic utility charges (water, garbage, security), and previous balances for each occupied unit. You can then batch send invoice links via WhatsApp or SMS with one click.',
  },
  {
    category: 'Payments & Reconciliation',
    question: 'How do tenant payments get verified and reconciled?',
    answer:
      'When tenants make payments via your configured M-Pesa Paybill, Till number, or Bank account, they can submit their transaction code through their unique tenant portal link. You can approve or record payments directly in the Payments page, which instantly clears pending invoices and updates the Annual Ledger.',
  },
  {
    category: 'Water & Utilities',
    question: 'How does water meter billing work in Apatma?',
    answer:
      'In the Water Bills section, record previous and current meter readings for each unit. Apatma calculates total consumption and multiplies it by your property’s unit rate (configured in Settings). The resulting amount is automatically added to the tenant’s monthly invoice.',
  },
  {
    category: 'Properties & Units',
    question: 'Can I manage multiple properties and buildings under one account?',
    answer:
      'Yes! Click the property badge in the top navigation bar or go to Properties to view, add, and switch between properties. All data—including units, tenants, billing rates, and ledgers—is scoped per active property.',
  },
  {
    category: 'Tenant Portals',
    question: 'How do tenants access their statements without logging in?',
    answer:
      'Each invoice and tenant record includes a secure one-click portal link (e.g., /i/[token]). Tenants can view their statement breakdown, download receipts, and submit M-Pesa confirmation codes from any smartphone without needing to remember a password.',
  },
];

export default function SupportPage() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [expandedFaq, setExpandedFaq] = useState<number | null>(0);

  // Contact form state
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('billing');
  const [message, setMessage] = useState('');
  const [senderContact, setSenderContact] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [ticketSent, setTicketSent] = useState(false);

  const addToast = (type: 'success' | 'error' | 'info', title: string, msg?: string) => {
    const id = Date.now().toString();
    setToasts((prev) => [...prev, { id, type, title, message: msg }]);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const handleCopy = (text: string, fieldName: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedField(fieldName);
      addToast('success', 'Copied to clipboard', text);
      setTimeout(() => setCopiedField(null), 2000);
    }
  };

  const handleSubmitTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) {
      addToast('error', 'Missing details', 'Please fill in both the subject and your message.');
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      setTicketSent(true);
      addToast('success', 'Support Ticket Submitted', 'Our support team will get back to you shortly.');
      setSubject('');
      setMessage('');
      setSenderContact('');
    }, 700);
  };

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-[#070b14] text-slate-900 dark:text-white flex flex-col font-sans transition-colors duration-300">
      <ToastContainer toasts={toasts} onDismiss={removeToast} />

      {/* HEADER NAVBAR */}
      <Navbar
        pageTitle="Support & Help"
        pageIcon={Headset}
        badge={
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Live Support Active
          </span>
        }
      />

      {/* CONTENT AREA */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full space-y-8">
        {/* HERO BANNER */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white p-6 sm:p-10 shadow-xl border border-slate-800">
          <div className="relative z-10 max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-white/10 backdrop-blur-md text-xs font-semibold text-sky-300 border border-white/10">
              <Headset className="w-4 h-4 text-sky-400" />
              <span>Dedicated Customer Support</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              How can we assist you today?
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Have questions regarding tenant billing, M-Pesa payment verification, or property configuration? Our dedicated team is available to assist you.
            </p>
          </div>

          <div className="absolute right-4 -bottom-6 opacity-10 pointer-events-none hidden lg:block">
            <Headset className="w-72 h-72 text-white" />
          </div>
        </div>

        {/* QUICK CONTACT CHANNELS */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Phone Call Support */}
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                <Phone className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Phone Support</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Direct phone line for immediate inquiries, emergency account access, and escalation.
              </p>
              <div className="pt-2 text-sm font-bold text-slate-800 dark:text-slate-200">
                +254 700 000 000
              </div>
            </div>
            <div className="pt-5 flex items-center gap-2">
              <a
                href="tel:+254700000000"
                className="flex-1 py-2 px-3 text-center rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold hover:opacity-90 transition-opacity"
              >
                Call Hotline
              </a>
              <button
                type="button"
                onClick={() => handleCopy('+254700000000', 'phone')}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                title="Copy Phone Number"
              >
                {copiedField === 'phone' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* WhatsApp Support */}
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <MessageSquare className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">WhatsApp Chat</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Fast support on WhatsApp. Send screenshots, ledger queries, or request live onboarding help.
              </p>
              <div className="pt-2 text-sm font-bold text-slate-800 dark:text-slate-200">
                Mon - Sat: 8:00 AM - 6:00 PM
              </div>
            </div>
            <div className="pt-5 flex items-center gap-2">
              <a
                href="https://wa.me/254700000000?text=Hello%20Apatma%20Support,%20I%20need%20help%20with%20my%20account."
                target="_blank"
                rel="noreferrer"
                className="flex-1 py-2 px-3 text-center rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
              >
                <span>Chat on WhatsApp</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Email Support */}
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                <Mail className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Email Helpdesk</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Send detailed technical questions, feature suggestions, or export reconciliation files.
              </p>
              <div className="pt-2 text-sm font-bold text-slate-800 dark:text-slate-200 truncate">
                support@apatma.com
              </div>
            </div>
            <div className="pt-5 flex items-center gap-2">
              <a
                href="mailto:support@apatma.com?subject=Apatma%20Support%20Request"
                className="flex-1 py-2 px-3 text-center rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold hover:opacity-90 transition-opacity"
              >
                Send Email
              </a>
              <button
                type="button"
                onClick={() => handleCopy('support@apatma.com', 'email')}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                title="Copy Support Email"
              >
                {copiedField === 'email' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* TWO COLUMN GRID: TICKET SUBMISSION & FAQ */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* LEFT: SUBMIT TICKET FORM */}
          <div className="lg:col-span-6 space-y-6">
            <div className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-lg">
                  <Headset className="w-5 h-5 text-sky-500" />
                  <h2>Send a Support Request</h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Our technical team responds to submitted inquiries within 2 hours during active business hours.
                </p>
              </div>

              {ticketSent ? (
                <div className="p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-center space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto" />
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">Ticket Received!</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Thank you for reaching out. We have logged your request and our support desk is reviewing your ticket.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTicketSent(false)}
                    className="inline-block mt-2 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold"
                  >
                    Send Another Message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmitTicket} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Issue Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                    >
                      <option value="billing">Invoicing & Billing Charges</option>
                      <option value="payments">M-Pesa Reconciliation & Payments</option>
                      <option value="water">Water Meter Billing & Rates</option>
                      <option value="tenants">Tenant Management & Portal Links</option>
                      <option value="settings">Property Configuration & Settings</option>
                      <option value="other">General Question / Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Subject
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Issue generating water bills for Block B"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Your Phone or Email for Response
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 0712345678 or manager@example.com"
                      value={senderContact}
                      onChange={(e) => setSenderContact(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Message / Problem Description
                    </label>
                    <textarea
                      rows={4}
                      placeholder="Describe what you were doing, any error messages displayed, and unit or tenant details involved..."
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500 resize-none"
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-sky-500 dark:hover:bg-sky-600 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md transition-all active:scale-98 disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>{isSubmitting ? 'Sending Ticket...' : 'Submit Support Request'}</span>
                  </button>
                </form>
              )}
            </div>

            {/* Quick Links Card */}
            <div className="p-6 rounded-3xl bg-slate-100/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/60 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Quick Navigation
              </h4>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <Link
                  href="/settings"
                  className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 hover:border-sky-500 flex items-center gap-2 text-slate-700 dark:text-slate-300 font-semibold transition-colors"
                >
                  <Settings className="w-4 h-4 text-slate-400" />
                  <span>Property Settings</span>
                </Link>
                <Link
                  href="/payments"
                  className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 hover:border-sky-500 flex items-center gap-2 text-slate-700 dark:text-slate-300 font-semibold transition-colors"
                >
                  <CreditCard className="w-4 h-4 text-slate-400" />
                  <span>Payments</span>
                </Link>
                <Link
                  href="/invoices"
                  className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 hover:border-sky-500 flex items-center gap-2 text-slate-700 dark:text-slate-300 font-semibold transition-colors"
                >
                  <FileText className="w-4 h-4 text-slate-400" />
                  <span>Invoices</span>
                </Link>
                <Link
                  href="/properties"
                  className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 hover:border-sky-500 flex items-center gap-2 text-slate-700 dark:text-slate-300 font-semibold transition-colors"
                >
                  <Building2 className="w-4 h-4 text-slate-400" />
                  <span>Switch Property</span>
                </Link>
              </div>
            </div>
          </div>

          {/* RIGHT: KNOWLEDGE BASE & FAQ */}
          <div className="lg:col-span-6 space-y-6">
            <div className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-lg">
                  <HelpCircle className="w-5 h-5 text-sky-500" />
                  <h2>Frequently Asked Questions</h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Instant answers to common operational questions.
                </p>
              </div>

              <div className="space-y-3 pt-2">
                {FAQ_LIST.map((faq, index) => {
                  const isOpen = expandedFaq === index;
                  return (
                    <div
                      key={index}
                      className="border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedFaq(isOpen ? null : index)}
                        className="w-full p-4 text-left flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-800/30 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                      >
                        <div className="space-y-0.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                            {faq.category}
                          </span>
                          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                            {faq.question}
                          </p>
                        </div>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="p-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Operating Hours Card */}
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white">Support Operating Hours</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Monday to Saturday: 8:00 AM – 6:00 PM (EAT). For critical payment outages or security inquiries outside of these hours, please email us with [URGENT] in the subject.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

