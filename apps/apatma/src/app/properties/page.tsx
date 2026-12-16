'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Plus,
  ArrowRight,
  MapPin,
  X,
  Loader2,
  CheckCircle2,
  Image as ImageIcon,
  Check,
  Upload,
  Trash2,
  Sun,
  Moon,
  Home,
  Users,
  Settings,
  ExternalLink,
  ChevronRight,
  ShieldAlert,
  Lock,
  AlertTriangle,
  ArrowRightLeft,
  UserCheck,
} from 'lucide-react';
import { PropertyCollaboratorsModal } from '../../components/PropertyCollaboratorsModal';
import { PropertyTransferModal } from '../../components/PropertyTransferModal';
import { IncomingTransfersBanner } from '../../components/IncomingTransfersBanner';
import { fetchIncomingTransfers } from '../../lib/collaborationService';
import { PropertyTransfer } from '../../types/database';
import { EditActionButton, DeleteActionButton } from '../../components/ActionButtons';
import { AppButton } from '../../components/AppButton';
import { DynamicButton } from '../../components/DynamicButton';
import { Navbar } from '../../components/Navbar';
import { supabase } from '../../lib/supabase';
import { Property } from '../../types/database';
import {
  fetchAllProperties,
  createProperty,
  updateProperty,
  deleteProperty,
  setStoredActiveProperty,
  setStoredActivePropertyId,
  getStoredActivePropertyId,
} from '../../lib/propertyService';
import { ToastContainer, ToastMessage } from '../../components/Toast';
import { useTheme } from '../../context/ThemeContext';
import { saveAppSettings, EMPTY_PROPERTY_SETTINGS } from '../../lib/settingsService';
import { useData } from '../../context/DataContext';

export const DEFAULT_PROPERTY_IMAGES = [
  {
    id: 'modern-apartments',
    name: 'Modern Apartments',
    url: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1000&q=80',
  },
  {
    id: 'luxury-villa',
    name: 'Luxury Villa',
    url: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1000&q=80',
  },
  {
    id: 'urban-residence',
    name: 'Urban Residence',
    url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1000&q=80',
  },
  {
    id: 'commercial-plaza',
    name: 'Commercial Plaza',
    url: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1000&q=80',
  },
  {
    id: 'suburban-estate',
    name: 'Suburban Estate',
    url: 'https://images.unsplash.com/photo-1570129477492-45c003edd2be?auto=format&fit=crop&w=1000&q=80',
  },
];

export default function PropertiesPage() {
  const router = useRouter();
  const { isDark, toggleTheme } = useTheme();

  const {
    properties,
    units,
    tenants,
    loading,
    hasLoadedOnce,
    refreshData,
    activePropertyId: contextActivePropId,
    setActivePropertyId,
  } = useData();

  const [propertyImageMap, setPropertyImageMap] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Layout State
  const [viewMode] = useState<'GRID' | 'LIST'>('GRID');

  // Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Property | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);

  // Collaborators & Transfer State
  const [collabProperty, setCollabProperty] = useState<Property | null>(null);
  const [transferProperty, setTransferProperty] = useState<Property | null>(null);
  const [incomingTransfers, setIncomingTransfers] = useState<PropertyTransfer[]>([]);
  const [currentUser, setCurrentUser] = useState<{ id?: string; email?: string }>({});

  // Form State
  const [propertyName, setPropertyName] = useState<string>('');
  const [propertyAddress, setPropertyAddress] = useState<string>('');
  const [propertyType, setPropertyType] = useState<string>('Residential Apartments');
  const [propertyStatus, setPropertyStatus] = useState<'ACTIVE' | 'ARCHIVED'>('ACTIVE');
  const [propertyImageUrl, setPropertyImageUrl] = useState<string>(DEFAULT_PROPERTY_IMAGES[0].url);

  // Load saved property images from localStorage
  const loadSavedImages = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      const data = localStorage.getItem('apatma_property_images');
      if (data) {
        setPropertyImageMap(JSON.parse(data));
      }
    } catch (err) {
      console.error('Error reading saved property images:', err);
    }
  }, []);

  // Save image mapping
  const saveImageForProperty = (propertyId: string, url: string) => {
    if (typeof window === 'undefined') return;
    try {
      const updated = { ...propertyImageMap, [propertyId]: url };
      setPropertyImageMap(updated);
      try {
        localStorage.setItem('apatma_property_images', JSON.stringify(updated));
      } catch (quotaErr) {
        console.warn('Could not cache property image to localStorage (quota exceeded):', quotaErr);
      }
    } catch (err) {
      console.error('Error saving image for property:', err);
    }
  };

  // Handle file upload from device
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setPropertyImageUrl(event.target.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Toast Helpers
  const addToast = (type: 'success' | 'error' | 'info', title: string, message?: string) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 5);
    setToasts((prev) => [...prev, { id, type, title, message }]);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Fetch user and incoming property transfer requests
  const loadIncomingTransfers = useCallback(async () => {
    try {
      const { data: authData } = await supabase.auth.getUser();
      if (authData?.user) {
        setCurrentUser({ id: authData.user.id, email: authData.user.email });
        if (authData.user.email) {
          const list = await fetchIncomingTransfers(authData.user.email);
          setIncomingTransfers(list);
        }
      }
    } catch (err) {
      console.error('Error fetching incoming transfers:', err);
    }
  }, []);

  useEffect(() => {
    loadSavedImages();
    loadIncomingTransfers();
  }, [loadSavedImages, loadIncomingTransfers]);

  // Helper to resolve property cover image
  const getCoverImageForProperty = (p: Property, index: number): string => {
    if (p.image_url) return p.image_url;
    if (propertyImageMap[p.id]) return propertyImageMap[p.id];
    const defaultIndex = index % DEFAULT_PROPERTY_IMAGES.length;
    return DEFAULT_PROPERTY_IMAGES[defaultIndex].url;
  };

  // Open Add Modal
  const openAddModal = () => {
    setPropertyName('');
    setPropertyAddress('');
    setPropertyType('Residential Apartments');
    setPropertyStatus('ACTIVE');
    setPropertyImageUrl(DEFAULT_PROPERTY_IMAGES[0].url);
    setIsAddModalOpen(true);
  };

  // Open Edit Modal
  const openEditModal = (p: Property) => {
    setEditingProperty(p);
    setPropertyName(p.name);
    setPropertyAddress(p.address || '');
    setPropertyType(p.property_type || 'Residential Apartments');
    setPropertyStatus(p.status || 'ACTIVE');
    setPropertyImageUrl(
      p.image_url || propertyImageMap[p.id] || DEFAULT_PROPERTY_IMAGES[0].url
    );
  };

  // Close Modals
  const closeModal = () => {
    setIsAddModalOpen(false);
    setEditingProperty(null);
  };

  // Handle Save (Create / Update)
  const handleSubmitProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propertyName.trim()) {
      addToast('error', 'Validation Error', 'Property name is required.');
      return;
    }

    setSaving(true);
    try {
      if (editingProperty) {
        await updateProperty(editingProperty.id, {
          name: propertyName.trim(),
          address: propertyAddress.trim(),
          property_type: propertyType,
          image_url: propertyImageUrl,
          status: propertyStatus,
        });
        saveImageForProperty(editingProperty.id, propertyImageUrl);
        const currentActive = getStoredActivePropertyId();
        if (currentActive === editingProperty.id || !currentActive) {
          setStoredActiveProperty(editingProperty.id, propertyName.trim());
        }
        addToast('success', 'Property Updated', `${propertyName} details were updated successfully.`);
      } else {
        const newProp = await createProperty({
          name: propertyName.trim(),
          address: propertyAddress.trim() || 'Nairobi, Kenya',
          propertyType,
          imageUrl: propertyImageUrl,
        });

        saveImageForProperty(newProp.id, propertyImageUrl);
        setStoredActiveProperty(newProp.id, newProp.name);
        // Initialize empty settings for this newly created unique property
        await saveAppSettings(EMPTY_PROPERTY_SETTINGS, newProp.id);
        addToast('success', 'Property Created', `${propertyName} was added to your portfolio.`);
      }

      closeModal();
      await refreshData(true);
    } catch (err: any) {
      console.error('Error saving property:', err);
      addToast('error', 'Save Failed', err.message || 'Failed to save property');
    } finally {
      setSaving(false);
    }
  };

  // Handle Property Deletion
  const handleConfirmDeleteProperty = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteProperty(deleteTarget.id);
      addToast('success', 'Property Deleted', `"${deleteTarget.name}" has been permanently removed.`);
      setDeleteTarget(null);
      await refreshData(true);
    } catch (err: any) {
      console.error('Error deleting property:', err);
      addToast('error', 'Delete Failed', err.message || 'Failed to delete property.');
    } finally {
      setDeleting(false);
    }
  };

  // Fallback to localStorage properties if properties array is temporarily empty during initial frame
  const displayProperties = useMemo(() => {
    if (properties.length > 0) return properties;
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem('apatma_cache_properties');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {}
    }
    return [];
  }, [properties]);

  // Select Property & Open Dashboard
  const handleSelectProperty = (propertyId: string) => {
    const selectedProp = displayProperties.find((p) => p.id === propertyId);
    setStoredActiveProperty(propertyId, selectedProp?.name);
    setActivePropertyId(propertyId);
    router.push(`/dashboard?propertyId=${propertyId}`);
  };

  // Quick Switch Active Property
  const handleSetOnlyActive = (e: React.MouseEvent, propertyId: string) => {
    e.stopPropagation();
    const selectedProp = displayProperties.find((p) => p.id === propertyId);
    if (selectedProp) {
      setStoredActiveProperty(propertyId, selectedProp.name);
      setActivePropertyId(propertyId);
      addToast('info', 'Active Property Switched', `Active property is now "${selectedProp.name}".`);
      window.dispatchEvent(new CustomEvent('apatma_property_change', { detail: selectedProp }));
    }
  };

  const activePropertyId =
    (contextActivePropId && contextActivePropId !== 'ALL' ? contextActivePropId : null) ||
    getStoredActivePropertyId() ||
    (displayProperties[0]?.id || '');
  const activeProperty = displayProperties.find((p) => p.id === activePropertyId);

  // Sorted Properties List
  const filteredProperties = useMemo(() => {
    return [...displayProperties].sort((a, b) => a.name.localeCompare(b.name));
  }, [displayProperties]);

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-[#070b14] text-slate-900 dark:text-white flex flex-col font-sans transition-colors duration-300">
      <ToastContainer toasts={toasts} onDismiss={removeToast} />

      {/* HEADER */}
      <Navbar
        pageTitle="Properties"
        pageIcon={Building2}
        onAddNew={openAddModal}
        addNewLabel="Add Property"
        onRefresh={refreshData}
        loading={loading}
      />

      {/* MAIN CONTAINER */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Incoming Transfers Banner (if any pending) */}
        {incomingTransfers.length > 0 && (
          <IncomingTransfersBanner
            transfers={incomingTransfers}
            currentUserId={currentUser.id}
            currentUserEmail={currentUser.email}
            onProcessed={() => {
              loadIncomingTransfers();
              refreshData(true);
              addToast('success', 'Handover Processed', 'Property management list updated.');
            }}
          />
        )}

        {/* CONTENT AREA */}
        {filteredProperties.length > 0 ? (
          viewMode === 'GRID' ? (
            /* RESPONSIVE CARDS GRID (1 col mobile, 2 col tablet, 3 col desktop) */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
            {filteredProperties.map((p, index) => {
              const isActive = activePropertyId === p.id;
              const coverImage = getCoverImageForProperty(p, index);

              return (
                <div
                  key={p.id}
                  onClick={() => handleSelectProperty(p.id)}
                  className={`group relative rounded-3xl border transition-all duration-300 overflow-hidden bg-white dark:bg-slate-900 flex flex-col cursor-pointer shadow-xs hover:shadow-2xl hover:-translate-y-1.5 ${
                    isActive
                      ? 'border-sky-500/90 ring-2 ring-sky-500/25 dark:ring-sky-500/20 shadow-lg shadow-sky-500/10'
                      : 'border-slate-200/90 dark:border-slate-800/90 hover:border-sky-300 dark:hover:border-sky-700/60'
                  }`}
                >
                  {/* Top Cover Image Container */}
                  <div className="relative h-56 sm:h-60 w-full overflow-hidden bg-slate-950 shrink-0">
                    <img
                      src={coverImage}
                      alt={p.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out opacity-90 group-hover:opacity-100"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />

                    {/* Property Title & Location Overlay at Bottom of Image */}
                    <div className="absolute bottom-4 left-4 right-4 z-10">
                      <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight capitalize drop-shadow-sm truncate group-hover:text-sky-300 transition-colors">
                        {p.name}
                      </h3>
                      <div className="flex items-center gap-1.5 text-slate-300 text-xs font-medium mt-1">
                        <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        <span className="truncate">{p.address || 'Nairobi, Kenya'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Card Actions Footer */}
                  <div className="p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2.5 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800/80">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCollabProperty(p);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100/90 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all cursor-pointer active:scale-95"
                        title="Manage Collaborators & Staff Access"
                      >
                        <Users className="w-3.5 h-3.5 text-slate-500" />
                        <span>Team</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setTransferProperty(p);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100/90 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all cursor-pointer active:scale-95"
                        title="Transfer Property Management"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5 text-slate-500" />
                        <span>Transfer</span>
                      </button>

                      <div className="w-[1px] h-4 bg-slate-200 dark:bg-slate-700 mx-0.5" />

                      <EditActionButton
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditModal(p);
                        }}
                      />
                      <DeleteActionButton
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(p);
                        }}
                        title={`Delete ${p.name}`}
                      />
                    </div>

                    <AppButton
                      variant="dark"
                      size="sm"
                      onClick={() => handleSelectProperty(p.id)}
                      icon={<ArrowRight className="w-3.5 h-3.5 text-white group-hover:translate-x-1 transition-transform" />}
                      iconPosition="right"
                    >
                      Dashboard
                    </AppButton>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* RESPONSIVE LIST VIEW */
          <div className="space-y-4">
            {filteredProperties.map((p, index) => {
              const isActive = activePropertyId === p.id;
              const coverImage = getCoverImageForProperty(p, index);

              return (
                <div
                  key={p.id}
                  onClick={() => handleSelectProperty(p.id)}
                  className={`group rounded-2xl sm:rounded-3xl border transition-all duration-300 overflow-hidden bg-white dark:bg-slate-900 flex flex-col sm:flex-row items-stretch cursor-pointer shadow-xs hover:shadow-xl ${
                    isActive
                      ? 'border-sky-500/90 ring-2 ring-sky-500/20 shadow-md shadow-sky-500/5'
                      : 'border-slate-200/80 dark:border-slate-800 hover:border-sky-300 dark:hover:border-sky-700/60'
                  }`}
                >
                  {/* Image Thumbnail */}
                  <div className="relative w-full sm:w-56 h-40 sm:h-auto overflow-hidden bg-slate-950 shrink-0">
                    <img
                      src={coverImage}
                      alt={p.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>

                  {/* Body Info */}
                  <div className="p-4 sm:p-5 flex-1 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white capitalize truncate group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                        {p.name}
                      </h3>
                      <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-xs font-medium">
                        <MapPin className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                        <span className="truncate">{p.address || 'Nairobi, Kenya'}</span>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto justify-end border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCollabProperty(p);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100/90 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all cursor-pointer active:scale-95"
                        title="Manage Collaborators & Staff Access"
                      >
                        <Users className="w-3.5 h-3.5 text-slate-500" />
                        <span>Team</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setTransferProperty(p);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100/90 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all cursor-pointer active:scale-95"
                        title="Transfer Property Management"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5 text-slate-500" />
                        <span>Transfer</span>
                      </button>

                      <div className="w-[1px] h-4 bg-slate-200 dark:bg-slate-700 mx-0.5 hidden sm:block" />

                      <EditActionButton
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditModal(p);
                        }}
                      />
                      <DeleteActionButton
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(p);
                        }}
                        title={`Delete ${p.name}`}
                      />
                      <AppButton
                        variant="dark"
                        size="sm"
                        onClick={() => handleSelectProperty(p.id)}
                        icon={<ArrowRight className="w-3.5 h-3.5 text-white group-hover:translate-x-1 transition-transform" />}
                        iconPosition="right"
                      >
                        Dashboard
                      </AppButton>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : !hasLoadedOnce || loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="animate-pulse bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4 shadow-xs"
              >
                <div className="h-44 bg-slate-200 dark:bg-slate-800 rounded-2xl w-full" />
                <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded w-2/3" />
                <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/2" />
              </div>
            ))}
          </div>
        ) : (
          <div className="p-16 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
            <Building2 className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
              No properties registered yet
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-5">
              Get started by creating your first property.
            </p>
            <AppButton
              variant="dark"
              onClick={openAddModal}
              icon={<Plus className="w-4 h-4 text-white" />}
            >
              Create First Property
            </AppButton>
          </div>
        )}
      </main>

      {/* CREATE / EDIT PROPERTY MODAL */}
      {(isAddModalOpen || editingProperty) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-fade-in">
          <div className="glass-panel w-full max-w-lg rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden bg-white dark:bg-slate-900 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 flex items-center justify-center font-bold">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    {editingProperty ? 'Edit Property Details' : 'Add New Property'}
                  </h3>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-medium">
                    Configure building name, location, and cover image
                  </span>
                </div>
              </div>
              <button
                onClick={closeModal}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitProperty} className="p-6 space-y-4 text-xs font-medium overflow-y-auto flex-1">
              {/* Cover Image Selector */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-2 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-sky-500" />
                  <span>Choose Cover Image</span>
                </label>
                
                {/* Default Preset Thumbnails */}
                <div className="grid grid-cols-5 gap-2 mb-2.5">
                  {DEFAULT_PROPERTY_IMAGES.map((img) => {
                    const isSelected = propertyImageUrl === img.url;
                    return (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => setPropertyImageUrl(img.url)}
                        className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-all group cursor-pointer ${
                          isSelected
                            ? 'border-sky-500 ring-2 ring-sky-500/30 shadow-xs'
                            : 'border-slate-200 dark:border-slate-700 opacity-70 hover:opacity-100'
                        }`}
                        title={img.name}
                      >
                        <img src={img.url} alt={img.name} className="w-full h-full object-cover" />
                        {isSelected && (
                          <div className="absolute inset-0 bg-sky-500/30 flex items-center justify-center text-white">
                            <Check className="w-3.5 h-3.5 drop-shadow" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Upload Custom Image Button */}
                <div className="flex items-center gap-2">
                  <label className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-sky-500 bg-slate-50/50 dark:bg-slate-800/50 hover:bg-sky-50/30 dark:hover:bg-sky-950/20 text-slate-600 dark:text-slate-300 cursor-pointer transition-all">
                    <Upload className="w-3.5 h-3.5 text-sky-500" />
                    <span>Upload Custom Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Property Name *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Sunrise Heights Apartments"
                  value={propertyName}
                  onChange={(e) => setPropertyName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  required
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Location / Address
                </label>
                <input
                  type="text"
                  placeholder="e.g. Rongai, Nairobi"
                  value={propertyAddress}
                  onChange={(e) => setPropertyAddress(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Property Type
                </label>
                <select
                  value={propertyType}
                  onChange={(e) => setPropertyType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                >
                  <option value="Residential Apartments">Residential Apartments</option>
                  <option value="Commercial Complex">Commercial Complex</option>
                  <option value="Mixed-Use Building">Mixed-Use Building</option>
                  <option value="Villa Estate">Villa Estate</option>
                </select>
              </div>

              <div className="pt-4 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 shrink-0">
                {editingProperty ? (
                  <button
                    type="button"
                    onClick={() => {
                      const target = editingProperty;
                      closeModal();
                      setDeleteTarget(target);
                    }}
                    className="px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <DynamicButton
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={saving}
                    icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                    className="!bg-sky-600 hover:!bg-sky-500 !border-sky-600 !text-white shadow-md shadow-sky-500/25"
                  >
                    {saving ? 'Saving...' : editingProperty ? 'Save Changes' : 'Create Property'}
                  </DynamicButton>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE PROPERTY CONFIRMATION MODAL WITH PROTECTIVE PREVENTATIVE GUARD */}
      {deleteTarget && (() => {
        const targetUnits = units.filter((u) => u.property_id === deleteTarget.id);
        const targetUnitIds = new Set(targetUnits.map((u) => u.id));
        const targetTenants = (tenants || []).filter((t) => t.unit_id && targetUnitIds.has(t.unit_id));
        const hasUnitsOrTenants = targetUnits.length > 0 || targetTenants.length > 0;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-fade-in">
            <div className={`glass-panel w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden bg-white dark:bg-slate-900 p-6 space-y-4 ${
              hasUnitsOrTenants
                ? 'border-amber-300 dark:border-amber-900/60'
                : 'border-rose-200 dark:border-rose-900/50'
            }`}>
              <div className="flex items-center gap-3">
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
                  hasUnitsOrTenants
                    ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                    : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                }`}>
                  {hasUnitsOrTenants ? <ShieldAlert className="w-5 h-5" /> : <Trash2 className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {hasUnitsOrTenants ? 'Cannot Delete Property' : 'Delete Property'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {hasUnitsOrTenants
                      ? 'Deletion blocked: Active records detected'
                      : `Are you sure you want to delete ${deleteTarget.name}?`}
                  </p>
                </div>
              </div>

              {hasUnitsOrTenants ? (
                <div className="space-y-3">
                  <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 text-xs text-amber-900 dark:text-amber-200 space-y-2">
                    <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
                      <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>Deletion is blocked to prevent data loss:</span>
                    </div>
                    <p className="leading-relaxed text-slate-700 dark:text-slate-300">
                      <strong>{deleteTarget.name}</strong> currently contains <strong className="text-rose-600 dark:text-rose-400 font-bold">{targetUnits.length} unit(s)</strong> and <strong className="text-rose-600 dark:text-rose-400 font-bold">{targetTenants.length} registered tenant(s)</strong>.
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-normal">
                      To protect your building data, financial ledger, and resident records from accidental deletion, all units and tenants must be removed or reassigned before this property can be deleted.
                    </p>
                  </div>

                  {targetUnits.length > 0 && (
                    <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 space-y-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        Existing Units in Property ({targetUnits.length}):
                      </span>
                      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                        {targetUnits.slice(0, 15).map((u) => (
                          <span
                            key={u.id}
                            className="px-2 py-0.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-[10px] font-bold"
                          >
                            Unit {u.unit_number}
                          </span>
                        ))}
                        {targetUnits.length > 15 && (
                          <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/60 text-slate-500 text-[10px] font-semibold">
                            +{targetUnits.length - 15} more
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-300 bg-rose-50/50 dark:bg-rose-950/30 border border-rose-200/60 dark:border-rose-900/40 p-3.5 rounded-2xl leading-relaxed">
                  This property has <strong>0 units</strong> and <strong>0 tenants</strong>. Deleting it will permanently remove <strong>{deleteTarget.name}</strong> from your portfolio.
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-xs"
                >
                  {hasUnitsOrTenants ? 'Close / Understood' : 'Cancel'}
                </button>

                {hasUnitsOrTenants ? (
                  <button
                    type="button"
                    disabled={true}
                    className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 font-bold text-xs flex items-center gap-1.5 cursor-not-allowed border border-slate-300 dark:border-slate-700"
                    title="You must remove all units before deleting this property"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Deletion Blocked</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleConfirmDeleteProperty}
                    className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                    <span>{deleting ? 'Deleting...' : 'Yes, Delete Property'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Property Collaborators Modal */}
      {collabProperty && (
        <PropertyCollaboratorsModal
          isOpen={!!collabProperty}
          onClose={() => setCollabProperty(null)}
          property={collabProperty}
          currentUserId={currentUser.id}
          currentUserEmail={currentUser.email}
          onUpdated={() => {
            addToast('success', 'Collaborators Updated', `Updated access permissions for ${collabProperty.name}.`);
          }}
        />
      )}

      {/* Property Transfer Handshake Modal */}
      {transferProperty && (
        <PropertyTransferModal
          isOpen={!!transferProperty}
          onClose={() => setTransferProperty(null)}
          property={transferProperty}
          currentUserId={currentUser.id}
          currentUserEmail={currentUser.email}
          currentOrgId={transferProperty.organization_id}
          unitsCount={units.filter((u) => u.property_id === transferProperty.id).length}
          tenantsCount={tenants.filter((t) => units.some((u) => u.property_id === transferProperty.id && u.id === t.unit_id)).length}
          onUpdated={() => {
            loadIncomingTransfers();
            refreshData(true);
            addToast('info', 'Transfer Status Updated', `Transfer details updated for ${transferProperty.name}.`);
          }}
        />
      )}
    </div>
  );
}
