'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  FileText,
  Upload,
  Download,
  Trash2,
  Eye,
  FileCheck,
  AlertCircle,
  FileSignature,
  RefreshCw,
  Camera,
  ScanLine,
  Image,
  Smartphone,
  Plus,
  RotateCcw,
  Check,
} from 'lucide-react';
import { Tenant, Unit, LeaseDocument, LeaseDocumentStatus } from '../types/database';
import {
  uploadLeaseDocument,
  getLeaseDocuments,
  deleteLeaseDocument,
  updateLeaseDocument,
  getDocumentPreviewUrl,
  getDocumentDownloadUrl,
  formatFileSize,
} from '../lib/leaseDocumentService';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface LeaseDocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenant: Tenant | null;
  unit?: Unit | null;
  onDocumentUpdated?: () => void;
}

type UploadTab = 'upload' | 'scan' | 'gallery';
type ModalView = 'documents' | 'upload';

const ACCEPTED_TYPES = '.pdf,image/jpeg,image/jpg,image/png,image/webp,image/heic,.docx';
const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20 MB

const STATUS_OPTIONS: { value: LeaseDocumentStatus; label: string; color: string }[] = [
  { value: 'SIGNED', label: 'Signed', color: 'emerald' },
  { value: 'DRAFT', label: 'Draft', color: 'amber' },
  { value: 'REVIEW', label: 'Review', color: 'sky' },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export const LeaseDocumentModal: React.FC<LeaseDocumentModalProps> = ({
  isOpen,
  onClose,
  tenant,
  unit,
  onDocumentUpdated,
}) => {
  // ---- State ---------------------------------------------------------------
  const [documents, setDocuments] = useState<LeaseDocument[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [view, setView] = useState<ModalView>('documents');
  const [activeTab, setActiveTab] = useState<UploadTab>('upload');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [thumbnailUrls, setThumbnailUrls] = useState<Record<string, string>>({});
  const [isDragging, setIsDragging] = useState(false);

  // Camera state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // ---- Helpers -------------------------------------------------------------

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const notify = useCallback(() => {
    if (onDocumentUpdated) onDocumentUpdated();
  }, [onDocumentUpdated]);

  // ---- Fetch documents on open ---------------------------------------------

  useEffect(() => {
    if (!isOpen || !tenant) return;
    setErrorMsg(null);
    setLoading(true);
    getLeaseDocuments(tenant.id)
      .then((docs) => {
        setDocuments(docs);
        setView(docs.length > 0 ? 'documents' : 'upload');
      })
      .catch((err) => {
        console.error('Error fetching documents:', err);
        setErrorMsg('Failed to load documents.');
      })
      .finally(() => setLoading(false));
  }, [isOpen, tenant]);

  // ---- Fetch thumbnails for image documents --------------------------------

  useEffect(() => {
    if (documents.length === 0) return;
    const imageDocs = documents.filter((d) => d.file_type?.startsWith('image/'));
    imageDocs.forEach(async (doc) => {
      if (thumbnailUrls[doc.id]) return;
      try {
        const url = await getDocumentPreviewUrl(doc.storage_path);
        setThumbnailUrls((prev) => ({ ...prev, [doc.id]: url }));
      } catch {
        // silently fail thumbnails
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documents]);

  // ---- Cleanup on close / unmount ------------------------------------------

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setCapturedImage(null);
      setCameraError(null);
      setActiveTab('upload');
      setDeleteConfirmId(null);
      setUploadProgress(0);
      setUploading(false);
      setIsDragging(false);
    }
  }, [isOpen, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Stop camera when switching away from scan tab
  useEffect(() => {
    if (activeTab !== 'scan') {
      stopCamera();
      setCapturedImage(null);
      setCameraError(null);
    }
  }, [activeTab, stopCamera]);

  // ---- Upload logic --------------------------------------------------------

  const doUpload = async (file: File) => {
    if (!tenant) return;
    if (file.size > MAX_FILE_SIZE) {
      setErrorMsg('File exceeds 20MB limit. Please choose a smaller file.');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setErrorMsg(null);

    // Simulate progress (real progress would need XHR / fetch with streams)
    const progressInterval = setInterval(() => {
      setUploadProgress((p) => {
        if (p >= 90) return p;
        return p + Math.random() * 15;
      });
    }, 200);

    try {
      const doc = await uploadLeaseDocument({
        tenantId: tenant.id,
        organizationId: tenant.organization_id,
        propertyId: unit?.property_id,
        file,
        status: 'SIGNED',
      });

      clearInterval(progressInterval);
      setUploadProgress(100);

      // Tiny delay so user sees 100%
      await new Promise((r) => setTimeout(r, 300));

      setDocuments((prev) => [doc, ...prev]);
      setView('documents');
      notify();
    } catch (err: any) {
      console.error('Upload failed:', err);
      setErrorMsg(err?.message || 'Failed to upload document.');
    } finally {
      clearInterval(progressInterval);
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) doUpload(file);
    // Reset so same file can be re-selected
    e.target.value = '';
  };

  // ---- Drag-and-drop -------------------------------------------------------

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) doUpload(file);
  };

  // ---- Camera logic --------------------------------------------------------

  const startCamera = async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch (err: any) {
      console.error('Camera access error:', err);
      if (err.name === 'NotAllowedError') {
        setCameraError(
          'Camera permission denied. Please allow camera access in your browser settings and try again.'
        );
      } else if (err.name === 'NotFoundError') {
        setCameraError('No camera found on this device.');
      } else {
        setCameraError('Unable to access camera. Please try another method.');
      }
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    setCapturedImage(dataUrl);
    stopCamera();
  };

  const retakePhoto = () => {
    setCapturedImage(null);
    startCamera();
  };

  const usePhoto = async () => {
    if (!capturedImage) return;
    try {
      const res = await fetch(capturedImage);
      const blob = await res.blob();
      const file = new File([blob], `lease_scan_${Date.now()}.jpg`, { type: 'image/jpeg' });
      setCapturedImage(null);
      await doUpload(file);
    } catch {
      setErrorMsg('Failed to process captured image.');
    }
  };

  // ---- Document actions ----------------------------------------------------

  const handlePreview = async (doc: LeaseDocument) => {
    try {
      const url = await getDocumentPreviewUrl(doc.storage_path);
      window.open(url, '_blank');
    } catch {
      setErrorMsg('Failed to generate preview URL.');
    }
  };

  const handleDownload = async (doc: LeaseDocument) => {
    try {
      const url = await getDocumentDownloadUrl(doc.storage_path);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.file_name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      setErrorMsg('Failed to download document.');
    }
  };

  const handleDelete = async (docId: string) => {
    try {
      await deleteLeaseDocument(docId);
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      setDeleteConfirmId(null);
      notify();
      if (documents.length <= 1) setView('upload');
    } catch {
      setErrorMsg('Failed to delete document.');
    }
  };

  const handleStatusChange = async (doc: LeaseDocument, newStatus: LeaseDocumentStatus) => {
    try {
      const updated = await updateLeaseDocument(doc.id, { status: newStatus });
      setDocuments((prev) => prev.map((d) => (d.id === doc.id ? updated : d)));
      notify();
    } catch {
      setErrorMsg('Failed to update status.');
    }
  };

  // ---- Guard ---------------------------------------------------------------

  if (!isOpen || !tenant) return null;

  // ---- Render helpers ------------------------------------------------------

  const isImageFile = (ft: string) => ft?.startsWith('image/');
  const isPdfFile = (ft: string, fn: string) =>
    ft === 'application/pdf' || fn?.toLowerCase().endsWith('.pdf');

  const statusBadge = (status: LeaseDocumentStatus) => {
    const opt = STATUS_OPTIONS.find((s) => s.value === status) || STATUS_OPTIONS[0];
    const colors: Record<string, string> = {
      emerald:
        'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
      amber:
        'bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800',
      sky: 'bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-800',
    };
    return (
      <span
        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${colors[opt.color]}`}
      >
        {opt.label}
      </span>
    );
  };

  // ---- Upload tabs content -------------------------------------------------

  const renderUploadTab = () => (
    <div
      className={`relative border-2 border-dashed rounded-3xl p-10 text-center transition-colors ${
        isDragging
          ? 'border-sky-500 bg-sky-50/50 dark:bg-sky-950/30'
          : 'border-slate-200 dark:border-slate-800 hover:border-sky-500 dark:hover:border-sky-500'
      }`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {uploading ? (
        <div className="flex flex-col items-center justify-center space-y-3">
          <RefreshCw className="w-8 h-8 text-sky-500 animate-spin" />
          <p className="text-sm font-bold text-slate-900 dark:text-white">Uploading...</p>
          {/* Progress bar */}
          <div className="w-full max-w-xs h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-sky-500 rounded-full transition-all duration-200"
              style={{ width: `${Math.min(uploadProgress, 100)}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {Math.round(uploadProgress)}%
          </p>
        </div>
      ) : (
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_TYPES}
            onChange={handleFileChange}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
          <div className="flex flex-col items-center justify-center space-y-2 pointer-events-none">
            <div className="w-14 h-14 rounded-2xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shadow-xs">
              <Upload className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white pt-2">
              Drag &amp; drop or browse
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
              Drop your signed lease agreement, photo scan, or Word document here, or click to
              browse from your device.
            </p>
            <p className="text-[11px] text-slate-400">
              Supports PDF, PNG, JPG, WEBP, HEIC, DOCX — up to 20MB
            </p>
          </div>
        </>
      )}
    </div>
  );

  const renderScanTab = () => (
    <div className="space-y-4">
      {/* Desktop notice */}
      <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-700 dark:text-amber-400">
        <Smartphone className="w-4 h-4 shrink-0 mt-0.5" />
        <span>Camera scanning works best on mobile devices, but you can use your webcam too.</span>
      </div>

      {cameraError && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-400">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{cameraError}</span>
        </div>
      )}

      {capturedImage ? (
        <div className="space-y-3">
          <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
            <img
              src={capturedImage}
              alt="Captured scan"
              className="w-full max-h-[400px] object-contain"
            />
          </div>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={retakePhoto}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retake
            </button>
            <button
              type="button"
              onClick={usePhoto}
              disabled={uploading}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              Use Photo
            </button>
          </div>
        </div>
      ) : cameraActive ? (
        <div className="space-y-3">
          <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-black relative">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full max-h-[400px] object-contain"
            />
            {/* Scan overlay */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-[80%] h-[70%] border-2 border-white/40 rounded-2xl" />
            </div>
          </div>
          <div className="flex justify-center">
            <button
              type="button"
              onClick={capturePhoto}
              className="w-16 h-16 rounded-full bg-white border-4 border-slate-300 dark:border-slate-600 shadow-lg hover:scale-105 transition-transform cursor-pointer flex items-center justify-center"
            >
              <div className="w-12 h-12 rounded-full bg-sky-500" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-10 space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center">
            <Camera className="w-8 h-8" />
          </div>
          <button
            type="button"
            onClick={startCamera}
            className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-2"
          >
            <Camera className="w-4 h-4" />
            Start Camera
          </button>
          <p className="text-[11px] text-slate-400 text-center max-w-xs">
            Position your document within the frame and tap capture
          </p>
        </div>
      )}

      {/* Hidden canvas for capture */}
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );

  const renderGalleryTab = () => (
    <div className="space-y-4">
      {uploading ? (
        <div className="py-10 flex flex-col items-center justify-center space-y-3">
          <RefreshCw className="w-8 h-8 text-sky-500 animate-spin" />
          <p className="text-sm font-bold text-slate-900 dark:text-white">Uploading...</p>
          <div className="w-full max-w-xs h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-sky-500 rounded-full transition-all duration-200"
              style={{ width: `${Math.min(uploadProgress, 100)}%` }}
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-8 space-y-4">
          {/* Photo / Camera (mobile-optimized) */}
          <div className="flex flex-col sm:flex-row gap-3 w-full max-w-sm">
            <label className="flex-1 flex flex-col items-center gap-2 p-6 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 hover:border-sky-500 dark:hover:border-sky-500 cursor-pointer transition-colors">
              <div className="w-12 h-12 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                <Image className="w-6 h-6" />
              </div>
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Photo Gallery
              </span>
              <span className="text-[11px] text-slate-400">Select images</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            <label className="flex-1 flex flex-col items-center gap-2 p-6 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 hover:border-sky-500 dark:hover:border-sky-500 cursor-pointer transition-colors">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <FileText className="w-6 h-6" />
              </div>
              <span className="text-xs font-bold text-slate-900 dark:text-white">Documents</span>
              <span className="text-[11px] text-slate-400">PDF, DOCX, Images</span>
              <input
                ref={galleryInputRef}
                type="file"
                accept={ACCEPTED_TYPES}
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          <p className="text-[11px] text-slate-400 text-center">
            Quick path to upload from your phone&apos;s gallery or files
          </p>
        </div>
      )}
    </div>
  );

  // ---- Tab definitions -----------------------------------------------------

  const tabs: { key: UploadTab; label: string; icon: React.ReactNode }[] = [
    { key: 'upload', label: 'Upload File', icon: <Upload className="w-3.5 h-3.5" /> },
    { key: 'scan', label: 'Scan Document', icon: <ScanLine className="w-3.5 h-3.5" /> },
    { key: 'gallery', label: 'From Gallery', icon: <Image className="w-3.5 h-3.5" /> },
  ];

  // ---- Document list view --------------------------------------------------

  const renderDocumentList = () => (
    <div className="space-y-4">
      {/* Header bar */}
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold text-slate-600 dark:text-slate-400">
          {documents.length} document{documents.length !== 1 ? 's' : ''} uploaded
        </p>
        <button
          type="button"
          onClick={() => setView('upload')}
          className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Document
        </button>
      </div>

      {/* Document cards */}
      <div className="space-y-3">
        {documents.map((doc) => {
          const isImg = isImageFile(doc.file_type);
          const isPdf = isPdfFile(doc.file_type, doc.file_name);

          return (
            <div
              key={doc.id}
              className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-3"
            >
              <div className="flex items-start gap-3">
                {/* Thumbnail */}
                <div className="w-14 h-14 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 overflow-hidden">
                  {isImg && thumbnailUrls[doc.id] ? (
                    <img
                      src={thumbnailUrls[doc.id]}
                      alt={doc.file_name}
                      className="w-full h-full object-cover rounded-xl"
                    />
                  ) : isPdf ? (
                    <FileText className="w-6 h-6 text-rose-500" />
                  ) : (
                    <FileCheck className="w-6 h-6 text-slate-400" />
                  )}
                </div>

                {/* Meta */}
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {doc.file_name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {formatFileSize(doc.file_size)} •{' '}
                    {new Date(doc.created_at).toLocaleDateString()}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    {statusBadge(doc.status)}
                  </div>
                </div>

                {/* Status selector */}
                <select
                  value={doc.status}
                  onChange={(e) =>
                    handleStatusChange(doc, e.target.value as LeaseDocumentStatus)
                  }
                  className="px-2 py-1 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handlePreview(doc)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Preview
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(doc)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>

                {deleteConfirmId === doc.id ? (
                  <div className="flex items-center gap-1.5 ml-auto">
                    <span className="text-[11px] text-rose-600 dark:text-rose-400 font-bold">
                      Delete?
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete(doc.id)}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700 transition-colors cursor-pointer"
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmId(null)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmId(doc.id)}
                    className="ml-auto p-1.5 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                    title="Delete Document"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  // ---- Upload view ---------------------------------------------------------

  const renderUploadView = () => (
    <div className="space-y-4">
      {/* Back button when documents exist */}
      {documents.length > 0 && (
        <button
          type="button"
          onClick={() => setView('documents')}
          className="text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer flex items-center gap-1"
        >
          ← Back to documents
        </button>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === tab.key
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            {tab.icon}
            <span className="hidden sm:inline">{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === 'upload' && renderUploadTab()}
      {activeTab === 'scan' && renderScanTab()}
      {activeTab === 'gallery' && renderGalleryTab()}
    </div>
  );

  // ---- Main render ---------------------------------------------------------

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-3xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl my-8 overflow-hidden flex flex-col max-h-[92vh]">
        {/* HEADER */}
        <div className="py-5 px-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center shadow-md">
              <FileSignature className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Lease Agreement: {tenant.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {unit ? `Unit ${unit.unit_number}` : 'Unassigned'} • Document Management &amp;
                Preview
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* CONTENT */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-400">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="ml-auto shrink-0 p-0.5 hover:bg-rose-100 dark:hover:bg-rose-900/40 rounded transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 text-xs">
              <RefreshCw className="w-6 h-6 animate-spin mb-2" />
              <span>Loading documents...</span>
            </div>
          ) : view === 'documents' && documents.length > 0 ? (
            renderDocumentList()
          ) : (
            renderUploadView()
          )}
        </div>

        {/* FOOTER */}
        <div className="py-4 px-6 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end bg-slate-50/50 dark:bg-slate-800/40">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold hover:opacity-90 transition-opacity"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
