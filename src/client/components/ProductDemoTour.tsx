import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronRight, Compass, Crosshair, ExternalLink, FileText, GitBranch, HelpCircle, Layers, Maximize2, Minimize2, PanelLeft, PanelRight, PanelTop, Search, Settings2, Table2, Tag, X } from 'lucide-react';
import { DEMO_CATEGORY_META, findDemoItemById, PRODUCT_DEMO_ITEMS, resolveDemoItemIdFromDomElement, type DemoCategoryId, type DemoMissionTablePreview, type DemoTourItem } from '../data/productDemoCatalog';

export type DemoDockPosition = 'left' | 'right' | 'top';

export interface ProductDemoTourProps {
  isOpen: boolean;
  initialItemId?: string | null;
  activeView: 'chat' | 'profile' | 'admin';
  isAdmin: boolean;
  onNavigateView: (view: 'chat' | 'profile' | 'admin') => void;
  onClose: () => void;
}

const ProductDemoTour: React.FC<ProductDemoTourProps> = ({ isOpen, initialItemId, activeView, isAdmin, onNavigateView, onClose }) => {
  const [selectedId, setSelectedId] = useState<string>(() => initialItemId || PRODUCT_DEMO_ITEMS[0].id);
  const [dockPosition, setDockPosition] = useState<DemoDockPosition>('right');
  const [drawerExpanded, setDrawerExpanded] = useState(false);
  const [sommaireOpen, setSommaireOpen] = useState(true);
  const [mobileView, setMobileView] = useState<'details' | 'sommaire'>('details');
  const [pointerMode, setPointerMode] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({
    pages: true,
    principaux: true,
    sous_composants: false,
    speciaux: true,
    workflow: false,
    etapes_logiciels: true,
  });
  const [openAccordions, setOpenAccordions] = useState<Record<string, boolean>>({
    nom: true,
    description: true,
    pourquoi: false,
    fonctionnement: false,
    correlations: false,
    'tables-bloc': true,
  });

  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const [hoverBox, setHoverBox] = useState<{
    rect: DOMRect;
    label: string;
    itemId: string;
  } | null>(null);
  const activeSommaireRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (isOpen && initialItemId && findDemoItemById(initialItemId)) {
      setSelectedId(initialItemId);
    }
  }, [isOpen, initialItemId]);

  const currentIndex = useMemo(() => {
    const idx = PRODUCT_DEMO_ITEMS.findIndex((i) => i.id === selectedId);
    return idx >= 0 ? idx : 0;
  }, [selectedId]);

  const currentItem: DemoTourItem = PRODUCT_DEMO_ITEMS[currentIndex] || PRODUCT_DEMO_ITEMS[0];

  // Sync Sommaire tree & auto-scroll active item into view when navigating
  useEffect(() => {
    if (!isOpen) return;
    setExpandedCategories((prev) => ({ ...prev, [currentItem.category]: true }));
    setOpenAccordions((prev) => ({
      ...prev,
      nom: true,
      description: true,
      'tables-bloc': true,
    }));
    const t = window.setTimeout(() => {
      activeSommaireRef.current?.scrollIntoView({
        block: 'nearest',
        behavior: 'smooth',
      });
    }, 60);
    return () => window.clearTimeout(t);
  }, [isOpen, currentItem.id, currentItem.category]);

  // Switch page view automatically when navigating to a page-bound component
  useEffect(() => {
    if (!isOpen) return;
    if (currentItem.requiredView && currentItem.requiredView !== activeView) {
      if (currentItem.requiredView === 'admin' && !isAdmin) return;
      onNavigateView(currentItem.requiredView);
    }
  }, [isOpen, currentItem.id, currentItem.requiredView, activeView, isAdmin, onNavigateView]);

  const measureTarget = useCallback(() => {
    if (!isOpen || !currentItem.targetSelector) {
      setTargetRect(null);
      return;
    }
    const el = document.querySelector(currentItem.targetSelector) as HTMLElement | null;
    if (!el) {
      setTargetRect(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      setTargetRect(null);
      return;
    }
    setTargetRect(rect);
  }, [isOpen, currentItem.targetSelector]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(measureTarget, 60);
    const interval = window.setInterval(measureTarget, 350);
    window.addEventListener('resize', measureTarget);
    window.addEventListener('scroll', measureTarget, true);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [isOpen, measureTarget, activeView]);

  const selectItem = useCallback((itemId: string) => {
    const item = findDemoItemById(itemId);
    if (!item) return;
    setSelectedId(item.id);
    setExpandedCategories((prev) => ({ ...prev, [item.category]: true }));
    setMobileView('details');
  }, []);

  const goPrev = useCallback(() => {
    const prevIdx = (currentIndex - 1 + PRODUCT_DEMO_ITEMS.length) % PRODUCT_DEMO_ITEMS.length;
    selectItem(PRODUCT_DEMO_ITEMS[prevIdx].id);
  }, [currentIndex, selectItem]);

  const goNext = useCallback(() => {
    const nextIdx = (currentIndex + 1) % PRODUCT_DEMO_ITEMS.length;
    selectItem(PRODUCT_DEMO_ITEMS[nextIdx].id);
  }, [currentIndex, selectItem]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape') onClose();
        return;
      }
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, goNext, goPrev, onClose]);

  // Default click-to-inspect mode on live application elements
  useEffect(() => {
    if (!isOpen || !pointerMode) {
      setHoverBox(null);
      return;
    }

    const handleMouseMove = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || target.closest('[data-demo-tour-ui="true"]')) {
        setHoverBox(null);
        return;
      }
      const matchedId = resolveDemoItemIdFromDomElement(target);
      if (!matchedId) {
        setHoverBox(null);
        return;
      }
      const matchedEl = target.closest('[data-demo-id]') as HTMLElement | null;
      const item = findDemoItemById(matchedId);
      if (!matchedEl || !item) {
        setHoverBox(null);
        return;
      }
      setHoverBox({
        rect: matchedEl.getBoundingClientRect(),
        label: item.nom,
        itemId: item.id,
      });
    };

    const handleClickCapture = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || target.closest('[data-demo-tour-ui="true"]')) {
        return;
      }
      const matchedId = resolveDemoItemIdFromDomElement(target);
      if (matchedId) {
        e.preventDefault();
        e.stopPropagation();
        selectItem(matchedId);
      }
    };

    document.addEventListener('mousemove', handleMouseMove, true);
    document.addEventListener('click', handleClickCapture, true);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove, true);
      document.removeEventListener('click', handleClickCapture, true);
    };
  }, [isOpen, pointerMode, selectItem]);

  const filteredByCategory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const map = new Map<DemoCategoryId, DemoTourItem[]>();
    DEMO_CATEGORY_META.forEach((cat) => map.set(cat.id, []));

    PRODUCT_DEMO_ITEMS.forEach((item) => {
      if (q) {
        const haystack = `${item.nom} ${item.groupLabel} ${item.subGroupLabel || ''} ${item.description}`.toLowerCase();
        if (!haystack.includes(q)) return;
      }
      map.get(item.category)?.push(item);
    });
    return map;
  }, [searchQuery]);

  if (!isOpen) return null;

  const isPageItem = Boolean(currentItem.isPage);
  const applyBackdropBlur = !isPageItem;

  const pad = 6;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
  const cut = targetRect
    ? {
        top: Math.max(0, targetRect.top - pad),
        left: Math.max(0, targetRect.left - pad),
        right: Math.min(vw, targetRect.right + pad),
        bottom: Math.min(vh, targetRect.bottom + pad),
      }
    : null;

  const tablesBlockPreview: DemoMissionTablePreview[] | undefined = currentItem.extraSections?.find((s) => s.tablesBlock && s.tablesBlock.length > 0)?.tablesBlock;

  const toggleAccordion = (key: string) => {
    setOpenAccordions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const correlatedItems = currentItem.correlations.map((cid) => findDemoItemById(cid)).filter((v): v is DemoTourItem => Boolean(v));

  const getSectionIcon = (key: string) => {
    switch (key) {
      case 'nom':
        return <Tag className='w-3.5 h-3.5 text-[#6B1102] shrink-0' />;
      case 'description':
        return <FileText className='w-3.5 h-3.5 text-[#6B1102] shrink-0' />;
      case 'pourquoi':
        return <HelpCircle className='w-3.5 h-3.5 text-[#6B1102] shrink-0' />;
      case 'fonctionnement':
        return <Settings2 className='w-3.5 h-3.5 text-[#6B1102] shrink-0' />;
      case 'correlations':
        return <GitBranch className='w-3.5 h-3.5 text-[#6B1102] shrink-0' />;
      case 'tables-bloc':
        return <Table2 className='w-3.5 h-3.5 text-[#6B1102] shrink-0' />;
      default:
        return <Compass className='w-3.5 h-3.5 text-[#6B1102] shrink-0' />;
    }
  };

  const accordionSections: {
    key: string;
    title: string;
    meta?: string;
    body: React.ReactNode;
  }[] = [
    {
      key: 'nom',
      title: 'Nom',
      meta: currentItem.categoryLabel,
      body: (
        <div className='space-y-1 text-[12.5px] leading-relaxed'>
          <div className='font-semibold text-[#1F1515]'>{currentItem.nom}</div>
          <div className='text-[11.5px] text-[#6B5555] flex flex-wrap items-center gap-1.5'>
            <span>{currentItem.categoryLabel}</span>
            <span aria-hidden='true'>·</span>
            <span>{currentItem.groupLabel}</span>
            {currentItem.subGroupLabel && (
              <>
                <span aria-hidden='true'>·</span>
                <span>{currentItem.subGroupLabel}</span>
              </>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'description',
      title: 'Description',
      body: <p className='text-[12.5px] text-[#3F2A2A] leading-relaxed'>{currentItem.description}</p>,
    },
    {
      key: 'pourquoi',
      title: 'Pourquoi',
      body: <p className='text-[12.5px] text-[#3F2A2A] leading-relaxed'>{currentItem.pourquoi}</p>,
    },
    {
      key: 'fonctionnement',
      title: 'Fonctionnement',
      body: <p className='text-[12.5px] text-[#3F2A2A] leading-relaxed'>{currentItem.fonctionnement}</p>,
    },
    ...(currentItem.extraSections || []).map((sec) => ({
      key: sec.id,
      title: sec.title,
      meta: sec.meta,
      body: (
        <div className='space-y-2.5 text-[12.5px] text-[#3F2A2A] leading-relaxed'>
          <p>{sec.content}</p>
          {sec.bullets && sec.bullets.length > 0 && (
            <ul className='space-y-1 pl-4 list-disc text-[#4B3232] text-[12px]'>
              {sec.bullets.map((b, idx) => (
                <li key={idx}>{b}</li>
              ))}
            </ul>
          )}
          {sec.tablesBlock && sec.tablesBlock.length > 0 && (
            <div className='rounded-xl border border-[#DFC0C0] bg-white p-2.5 space-y-2'>
              <div className='text-[11px] font-semibold text-[#6B1102]'>Bloc unifié · {sec.tablesBlock.length} tables liées</div>
              <div className='space-y-1.5'>
                {sec.tablesBlock.map((tbl, idx) => (
                  <div key={idx} className='rounded-lg border border-[#EED9D9] bg-[#FDF8F8] px-2.5 py-2'>
                    <div className='text-[11.5px] font-semibold text-[#2A1414]'>{tbl.title}</div>
                    <div className='text-[11px] text-[#6B5555] mt-0.5'>{tbl.purpose}</div>
                    <div className='text-[10.5px] font-mono text-[#6B1102] mt-1 truncate'>{tbl.columns.join(' | ')}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ),
    })),
    {
      key: 'correlations',
      title: 'Composants en corrélation',
      meta: `${correlatedItems.length} lien${correlatedItems.length > 1 ? 's' : ''}`,
      body:
        correlatedItems.length > 0 ? (
          <div className='flex flex-col gap-1.5'>
            {correlatedItems.map((rel) => (
              <button key={rel.id} type='button' onClick={() => selectItem(rel.id)} className='w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#E5C9C9] bg-white hover:bg-[#FAF0F0] text-left text-xs text-[#2A1414] transition-colors cursor-pointer'>
                <span className='truncate font-medium'>{rel.nom}</span>
                <ExternalLink className='w-3.5 h-3.5 text-[#6B1102] shrink-0' />
              </button>
            ))}
          </div>
        ) : (
          <p className='text-xs text-[#6B5555]'>Aucune corrélation directe déclarée.</p>
        ),
    },
  ];

  // Unified component geometry: Left / Right / Top, expanding smoothly when Sommaire rail is visible
  const getUnifiedDrawerClass = (): string => {
    if (drawerExpanded) {
      return 'fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(94vw,1040px)] h-[82vh]';
    }
    if (dockPosition === 'top') {
      return sommaireOpen ? 'fixed top-3 left-1/2 -translate-x-1/2 w-[min(94vw,920px)] h-[60vh] min-h-[50vh] max-h-[75vh]' : 'fixed top-3 left-1/2 -translate-x-1/2 w-[min(94vw,660px)] h-[56vh] min-h-[50vh] max-h-[75vh]';
    }
    const horizontalAnchor = dockPosition === 'left' ? 'left-3' : 'right-3';
    const widthClass = sommaireOpen ? 'w-[94vw] md:w-[min(46vw,650px)] md:min-w-[540px]' : 'w-[92vw] sm:w-[25vw] sm:min-w-[335px] sm:max-w-[445px]';

    return `fixed top-1/2 -translate-y-1/2 ${horizontalAnchor} ${widthClass} h-[70vh] min-h-[50vh] max-h-[75vh]`;
  };

  const renderSommaireContent = () => (
    <div className='flex flex-col h-full bg-[#FAF4F4] text-[#2A1414]'>
      {/* Search & Eligible Counter inside unified burgundy/ivory brand */}
      <div className='px-3 py-2.5 border-b border-[#EED9D9] space-y-2 shrink-0 bg-[#FAF4F4]'>
        <div className='flex items-center justify-between text-[11px] font-semibold text-[#6B1102]'>
          <span className='flex items-center gap-1.5'>
            <Layers className='w-3.5 h-3.5 shrink-0' />
            <span>Sommaire du Tour</span>
          </span>
          <span className='tabular-nums font-mono text-[#6B1102]'>
            {String(currentIndex + 1).padStart(2, '0')} / {String(PRODUCT_DEMO_ITEMS.length).padStart(2, '0')}
          </span>
        </div>
        <div className='relative'>
          <Search className='w-3.5 h-3.5 text-[#8E7373] absolute left-2.5 top-1/2 -translate-y-1/2' />
          <input type='text' value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder='Rechercher un composant...' className='w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-white border border-[#E5C9C9] text-xs text-[#1F1515] placeholder:text-[#9A8080] focus:outline-none focus:border-[#6B1102]' />
        </div>
      </div>

      {/* Expandable Category Tree */}
      <div className='flex-1 overflow-y-auto p-2 space-y-1.5'>
        {DEMO_CATEGORY_META.map((cat) => {
          const items = filteredByCategory.get(cat.id) || [];
          if (items.length === 0) return null;
          const isCatOpen = searchQuery.trim().length > 0 ? true : Boolean(expandedCategories[cat.id]);

          const grouped = new Map<string, DemoTourItem[]>();
          items.forEach((item) => {
            const list = grouped.get(item.groupLabel) || [];
            list.push(item);
            grouped.set(item.groupLabel, list);
          });

          return (
            <div key={cat.id} className='rounded-xl border border-[#E5C9C9] bg-white overflow-hidden'>
              <button
                type='button'
                onClick={() =>
                  setExpandedCategories((prev) => ({
                    ...prev,
                    [cat.id]: !isCatOpen,
                  }))
                }
                className='w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left text-[11.5px] font-semibold text-[#2A1414] hover:bg-[#FDF8F8] transition-colors cursor-pointer'
              >
                <span className='truncate'>{cat.label}</span>
                <span className='flex items-center gap-1 shrink-0 text-[10.5px] text-[#7D6363] tabular-nums'>
                  <span>{items.length}</span>
                  {isCatOpen ? <ChevronDown className='w-3.5 h-3.5 text-[#6B1102]' /> : <ChevronRight className='w-3.5 h-3.5 text-[#7D6363]' />}
                </span>
              </button>

              {isCatOpen && (
                <div className='px-1.5 pb-1.5 pt-0.5 border-t border-[#F3E4E4] space-y-1 bg-[#FDF9F9]'>
                  {Array.from(grouped.entries()).map(([groupName, groupItems]) => (
                    <div key={groupName} className='space-y-0.5'>
                      {(groupItems.length > 1 || cat.id === 'etapes_logiciels' || cat.id === 'speciaux' || cat.id === 'workflow') && <div className='px-2 pt-1 text-[10px] font-medium text-[#8E7373] truncate'>{groupName}</div>}
                      {groupItems.map((item) => {
                        const isSelected = item.id === currentItem.id;
                        return (
                          <button key={item.id} ref={isSelected ? activeSommaireRef : undefined} type='button' onClick={() => selectItem(item.id)} className={`w-full px-2.5 py-1.5 rounded-lg text-left text-[11.5px] transition-colors cursor-pointer flex items-center justify-between gap-1.5 ${isSelected ? 'bg-[#6B1102] text-white font-semibold' : 'text-[#3F2A2A] hover:bg-[#F7EBEB] hover:text-[#6B1102]'}`}>
                            <span className='truncate'>{item.nom}</span>
                            {item.isPage && <span className={`text-[9.5px] shrink-0 ${isSelected ? 'text-white/80' : 'text-[#8E7373]'}`}>Page</span>}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className='fixed inset-0 z-[9000] pointer-events-none select-none' aria-live='polite'>
      {/* 1. Backdrop Blur / Unblurred Cutout (DEMO C) — disabled when item is a Page */}
      {applyBackdropBlur ? (
        cut ? (
          <>
            <div className={`fixed left-0 right-0 top-0 backdrop-blur-[6px] bg-black/55 transition-all duration-200 ${pointerMode ? 'pointer-events-none' : 'pointer-events-auto'}`} style={{ height: cut.top }} />
            <div className={`fixed left-0 right-0 bottom-0 backdrop-blur-[6px] bg-black/55 transition-all duration-200 ${pointerMode ? 'pointer-events-none' : 'pointer-events-auto'}`} style={{ top: cut.bottom }} />
            <div
              className={`fixed left-0 backdrop-blur-[6px] bg-black/55 transition-all duration-200 ${pointerMode ? 'pointer-events-none' : 'pointer-events-auto'}`}
              style={{
                top: cut.top,
                height: Math.max(0, cut.bottom - cut.top),
                width: cut.left,
              }}
            />
            <div
              className={`fixed right-0 backdrop-blur-[6px] bg-black/55 transition-all duration-200 ${pointerMode ? 'pointer-events-none' : 'pointer-events-auto'}`}
              style={{
                top: cut.top,
                height: Math.max(0, cut.bottom - cut.top),
                left: cut.right,
              }}
            />

            <div
              className='fixed rounded-xl border-2 border-[#6B1102] shadow-[0_0_0_2px_rgba(255,255,255,0.85)] pointer-events-none transition-all duration-200 z-[9005]'
              style={{
                top: cut.top,
                left: cut.left,
                width: Math.max(0, cut.right - cut.left),
                height: Math.max(0, cut.bottom - cut.top),
              }}
            >
              <div className='absolute -top-6 left-0 px-2.5 py-0.5 rounded-md bg-[#6B1102] text-white text-[11px] font-semibold whitespace-nowrap shadow-md'>{currentItem.nom}</div>
            </div>
          </>
        ) : (
          <div className={`fixed inset-0 backdrop-blur-[6px] bg-black/50 transition-all duration-200 ${pointerMode ? 'pointer-events-none' : 'pointer-events-auto'}`} />
        )
      ) : null}

      {/* Hover indicator during click-to-inspect mode */}
      {pointerMode && hoverBox && (
        <div
          className='fixed rounded-lg border-2 border-amber-400 bg-amber-400/10 pointer-events-none z-[9006] transition-all duration-75'
          style={{
            top: Math.max(0, hoverBox.rect.top - 3),
            left: Math.max(0, hoverBox.rect.left - 3),
            width: hoverBox.rect.width + 6,
            height: hoverBox.rect.height + 6,
          }}
        >
          <div className='absolute -top-6 left-0 px-2 py-0.5 rounded bg-[#6B1102] border border-amber-300/60 text-[11px] font-medium text-white whitespace-nowrap shadow'>{hoverBox.label}</div>
        </div>
      )}

      {/* Unblurred mission-step unified table block preview (2 to 9 tables) when explaining an etape de mission */}
      {!isPageItem && !drawerExpanded && tablesBlockPreview && tablesBlockPreview.length > 0 && (
        <div data-demo-tour-ui='true' className={`pointer-events-auto fixed z-[9015] hidden xl:flex flex-col rounded-2xl bg-white border border-[#D8B8B8] text-[#1F1515] shadow-2xl overflow-hidden ${dockPosition === 'top' ? 'bottom-4 left-1/2 -translate-x-1/2 w-[min(64vw,760px)] max-h-[30vh]' : dockPosition === 'left' ? 'top-1/2 -translate-y-1/2 right-4 w-[min(34vw,440px)] max-h-[70vh]' : 'top-1/2 -translate-y-1/2 left-4 w-[min(34vw,440px)] max-h-[70vh]'}`}>
          <div className='px-4 py-2.5 bg-[#6B1102] text-white flex items-center justify-between gap-2 shrink-0'>
            <div className='flex items-center gap-2 min-w-0'>
              <Table2 className='w-4 h-4 shrink-0' />
              <span className='text-xs font-semibold truncate'>{currentItem.nom}</span>
            </div>
            <span className='text-[11px] text-white/80 tabular-nums shrink-0'>Bloc de {tablesBlockPreview.length} tables</span>
          </div>
          <div className='p-3 overflow-y-auto bg-[#FAF4F4]'>
            <div className='rounded-xl border border-[#DFC0C0] bg-white p-3 space-y-2.5'>
              {tablesBlockPreview.map((tbl, idx) => (
                <div key={idx} className='rounded-lg border border-[#EED9D9] overflow-hidden bg-white'>
                  <div className='px-3 py-1.5 bg-[#6B1102] text-white flex items-center justify-between gap-2'>
                    <span className='text-[11.5px] font-semibold truncate'>{tbl.title}</span>
                    <span className='text-[10px] text-white/80 tabular-nums shrink-0'>{tbl.columns.length} colonnes</span>
                  </div>
                  <div className='px-3 py-2 space-y-1'>
                    <div
                      className='grid gap-1 text-[10.5px] font-mono text-[#6B1102]'
                      style={{
                        gridTemplateColumns: `repeat(${Math.min(tbl.columns.length, 5)}, minmax(0, 1fr))`,
                      }}
                    >
                      {tbl.columns.slice(0, 5).map((col, cIdx) => (
                        <span key={cIdx} className='truncate bg-[#FAF0F0] border border-[#EED9D9] px-1.5 py-0.5 rounded'>
                          {col}
                        </span>
                      ))}
                    </div>
                    <p className='text-[11px] text-[#5C4545]'>{tbl.purpose}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. Unified Product Demo Component: Merged Sommaire + Sliding Accordion Drawer */}
      <section data-demo-tour-ui='true' aria-label='Product Demo Tour' className={`pointer-events-auto ${getUnifiedDrawerClass()} rounded-2xl bg-white border border-[#D8B8B8] text-[#1F1515] shadow-[0_24px_64px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden z-[9030] transition-all duration-200`}>
        {/* Unified Burgundy Header */}
        <header className='px-3.5 py-3 bg-[#6B1102] text-white shrink-0 space-y-2'>
          <div className='flex items-start justify-between gap-2'>
            <div className='flex items-center gap-2.5 min-w-0'>
              <div className='w-8 h-8 rounded-xl bg-white text-[#6B1102] flex items-center justify-center shrink-0'>
                <Compass className='w-4 h-4' />
              </div>
              <div className='min-w-0'>
                <h2 className='text-[13.5px] font-semibold text-white truncate'>{currentItem.nom}</h2>
                <p className='text-[11px] text-white/75 truncate'>
                  {currentItem.categoryLabel} · {currentItem.groupLabel}
                </p>
              </div>
            </div>

            <div className='flex items-center gap-1 shrink-0'>
              <button type='button' onClick={() => setDrawerExpanded((v) => !v)} className='p-1.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer' title={drawerExpanded ? 'Réduire le menu' : 'Agrandir le menu'} aria-label={drawerExpanded ? 'Réduire le menu' : 'Agrandir le menu'}>
                {drawerExpanded ? <Minimize2 className='w-3.5 h-3.5' /> : <Maximize2 className='w-3.5 h-3.5' />}
              </button>
              <button type='button' onClick={onClose} className='p-1.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer' title='Fermer le Product Demo' aria-label='Fermer le Product Demo'>
                <X className='w-3.5 h-3.5' />
              </button>
            </div>
          </div>

          {/* Single-Row Control Toolbar */}
          <div className='flex items-center justify-between gap-1.5 overflow-x-auto'>
            <div className='flex items-center gap-1.5 shrink-0'>
              <button type='button' onClick={() => setSommaireOpen((v) => !v)} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${sommaireOpen ? 'bg-white text-[#6B1102] border-white' : 'bg-white/10 border-white/20 text-white hover:bg-white/20'}`} title='Afficher ou masquer le sommaire intégré'>
                <PanelLeft className='w-3 h-3' />
                <span>Sommaire</span>
              </button>

              <button type='button' onClick={() => setPointerMode((v) => !v)} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${pointerMode ? 'bg-amber-300 text-[#3B1008] border-amber-200 font-semibold' : 'bg-white/10 border-white/20 text-white hover:bg-white/20'}`} title='Cliquer directement sur un élément de la page pour l’expliquer'>
                <Crosshair className='w-3 h-3' />
                <span>Pointer</span>
              </button>
            </div>

            <div className='inline-flex items-center p-0.5 rounded-lg bg-black/20 border border-white/15 shrink-0'>
              <button type='button' onClick={() => setDockPosition('left')} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${dockPosition === 'left' ? 'bg-white text-[#6B1102]' : 'text-white/80 hover:text-white'}`} title='Ancrer à gauche'>
                <PanelLeft className='w-3 h-3' />
                <span>G</span>
              </button>
              <button type='button' onClick={() => setDockPosition('top')} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${dockPosition === 'top' ? 'bg-white text-[#6B1102]' : 'text-white/80 hover:text-white'}`} title='Ancrer en haut'>
                <PanelTop className='w-3 h-3' />
                <span>H</span>
              </button>
              <button type='button' onClick={() => setDockPosition('right')} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${dockPosition === 'right' ? 'bg-white text-[#6B1102]' : 'text-white/80 hover:text-white'}`} title='Ancrer à droite'>
                <PanelRight className='w-3 h-3' />
                <span>D</span>
              </button>
            </div>
          </div>

          {/* Mobile view switch when Sommaire is open on narrow screens */}
          {sommaireOpen && (
            <div className='flex md:hidden items-center gap-1 p-0.5 rounded-lg bg-black/20 border border-white/15'>
              <button type='button' onClick={() => setMobileView('sommaire')} className={`flex-1 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${mobileView === 'sommaire' ? 'bg-white text-[#6B1102]' : 'text-white/80'}`}>
                Sommaire ({PRODUCT_DEMO_ITEMS.length})
              </button>
              <button type='button' onClick={() => setMobileView('details')} className={`flex-1 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${mobileView === 'details' ? 'bg-white text-[#6B1102]' : 'text-white/80'}`}>
                Explications
              </button>
            </div>
          )}
        </header>

        {/* Unified Split Body: Integrated Sommaire Rail (left) + Accordion Details (right) */}
        <div className='flex-1 min-h-0 flex overflow-hidden bg-white'>
          {sommaireOpen && (
            <aside aria-label='Sommaire du Tour' className={`${mobileView === 'sommaire' ? 'flex w-full' : 'hidden'} md:flex md:w-[228px] lg:w-[240px] shrink-0 border-r border-[#EED9D9] flex-col min-h-0 overflow-hidden`}>
              {renderSommaireContent()}
            </aside>
          )}

          {/* Right Pane: Breadcrumb + Stacked Accordion Rubriques */}
          <div className={`${sommaireOpen && mobileView === 'sommaire' ? 'hidden md:flex' : 'flex'} flex-1 min-w-0 flex-col min-h-0 bg-white`}>
            {/* Linked Breadcrumb Bar */}
            <div className='px-4 py-2 bg-[#FAF4F4] border-b border-[#EED9D9] flex items-center justify-between gap-2 text-[11px] text-[#6B5555] shrink-0'>
              <span className='truncate'>
                {currentItem.groupLabel}
                {currentItem.subGroupLabel ? ` · ${currentItem.subGroupLabel}` : ''} · {isPageItem ? 'Page (sans flou)' : targetRect ? 'Élément ciblé' : 'Vue détaillée'}
              </span>
              <span className='tabular-nums font-mono font-semibold text-[#6B1102] shrink-0'>
                {String(currentIndex + 1).padStart(2, '0')} / {String(PRODUCT_DEMO_ITEMS.length).padStart(2, '0')}
              </span>
            </div>

            {/* Accordion Rubriques Body */}
            <div className='flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-white'>
              {accordionSections.map((section) => {
                const isSecOpen = Boolean(openAccordions[section.key]);
                return (
                  <div key={section.key} className='rounded-xl border border-[#E5C9C9] bg-white overflow-hidden transition-colors'>
                    <button type='button' onClick={() => toggleAccordion(section.key)} aria-expanded={isSecOpen} className='w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#FDF8F8] transition-colors cursor-pointer'>
                      <span className='flex items-center gap-2 min-w-0'>
                        {getSectionIcon(section.key)}
                        <span className='text-[12.5px] font-semibold text-[#2A1414] truncate'>{section.title}</span>
                        {section.meta && <span className='text-[11px] text-[#7D6363] truncate'>· {section.meta}</span>}
                      </span>
                      <ChevronDown className={`w-4 h-4 text-[#7D6363] shrink-0 transition-transform duration-150 ${isSecOpen ? 'rotate-180 text-[#6B1102]' : ''}`} />
                    </button>
                    {isSecOpen && (
                      <div className='px-3 pb-3 pt-1'>
                        <div className='rounded-xl bg-[#FDF8F8] border border-[#EED9D9] p-3'>{section.body}</div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Unified Burgundy Footer */}
        <footer className='px-4 py-2.5 bg-[#6B1102] text-white flex items-center justify-between gap-2 shrink-0'>
          <div className='flex items-center gap-1.5'>
            <button type='button' onClick={goPrev} className='inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap shrink-0' title='Élément précédent (Flèche gauche)'>
              <ArrowLeft className='w-3.5 h-3.5' />
              <span>Précédent</span>
            </button>
            <button type='button' onClick={goNext} className='inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap shrink-0' title='Élément suivant (Flèche droite)'>
              <span>Suivant</span>
              <ArrowRight className='w-3.5 h-3.5' />
            </button>
          </div>

          <button type='button' onClick={onClose} className='px-3.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0'>
            Fermer
          </button>
        </footer>
      </section>
    </div>
  );
};

export default ProductDemoTour;
