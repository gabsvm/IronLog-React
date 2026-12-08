
import React, { useMemo } from 'react';
// Import ONLY used icons to allow Tree Shaking (Drastic bundle size reduction)
import {
    Cpu, Activity, Star, Square, Pause, Menu, Layout, FileText, BarChart2, BarChart3, Edit, Plus, Check,
    SkipForward, ArrowRight, TrendingUp, TrendingDown, RefreshCw, Settings, DownloadCloud, Minus, Dumbbell,
    ChevronLeft, Eye, Link, Unlink, Sun, Moon, Info, Download, Upload, CloudOff, Clock, Search,
    GripVertical, MoreVertical, MoreHorizontal, ExternalLink, VideoOff, Layers, Zap, Calendar, Home, User, LogOut,
    Trash2, X, CornerDownRight, Share2, AlertTriangle, Play, ChevronRight, Bot, Lock, Crown, Copy,
    ChevronUp, ChevronDown, Anchor, EyeOff, CheckCircle, Flame, Heart, Apple, UtensilsCrossed, Bike, Timer, Utensils, Droplet, Scale,
    Trophy, Pencil, Target, RotateCcw, CirclePlus, Circle, Repeat, Repeat2, Grid3X3,
    BookOpen, AlertCircle, ArrowLeft, ArrowUpDown, Shield, FastForward, Gauge, Smartphone, Palette, Globe, Cloud,
    Bell, Bookmark,
    Filter, AlignCenter, Archive, ArchiveRestore, ArrowUp, ArrowDown, Award, ChevronsDown, CircleDot, CloudDownload, CornerRightDown, Crosshair, Edit3, FilePlus, Flag, Folder, Footprints, History, Loader, Maximize2, MessageSquare, Shuffle, SlidersHorizontal, Sunrise, Tag, Triangle
} from 'lucide-react';

// Static Map of icons used in the app
export const ICON_MAP = {
    Bot, Cpu, Activity, Star, Square, Pause, Menu, Layout, FileText, BarChart2, BarChart3, Edit, Plus, Check,
    SkipForward, ArrowRight, TrendingUp, TrendingDown, RefreshCw, Settings, DownloadCloud, Minus, Dumbbell,
    ChevronLeft, Eye, Link, Unlink, Sun, Moon, Info, Download, Upload, CloudOff, Clock, Search,
    GripVertical, MoreVertical, MoreHorizontal, ExternalLink, VideoOff, Layers, Zap, Calendar, Home, User, LogOut,
    Trash2, X, CornerDownRight, Share2, AlertTriangle, Play, ChevronRight, Lock, Crown, Copy,
    ChevronUp, ChevronDown, Anchor, EyeOff, CheckCircle, Flame, Heart, Apple, UtensilsCrossed, Bike, Timer, Utensils, Droplet, Scale,
    Trophy, Pencil, Target, RotateCcw, Circle, Repeat, Repeat2,
    BookOpen, AlertCircle, ArrowLeft, ArrowUpDown, Shield, FastForward, Gauge, Smartphone, Palette, Globe, Cloud,
    Bell, Bookmark,
    Filter, AlignCenter, Archive, ArchiveRestore, ArrowUp, ArrowDown, Award, ChevronsDown, CircleDot, CloudDownload, CornerRightDown, Crosshair, Edit3, FilePlus, Flag, Folder, Footprints, History, Loader, Maximize2, MessageSquare, Shuffle, SlidersHorizontal, Sunrise, Tag, Triangle,
    // Renamed in lucide-react v0.376+
    PlusCircle: CirclePlus,
    // Grid3X3 lucide naming vs Grid3x3 usage alias
    Grid3x3: Grid3X3,
    // Aliases for backward compatibility or logical mapping
    BrainCircuit: Activity,
    Sparkles: Star,
    Running: Activity
} satisfies Record<string, React.ElementType>;

export type IconName = keyof typeof ICON_MAP;

interface IconProps extends React.SVGProps<SVGSVGElement> {
    name: string;
    size?: number | string;
    strokeWidth?: number | string;
}

// Optimization: Memoize the Icon component to prevent re-rendering identical SVGs 
// during parent updates (like timer ticks or drag operations).
export const Icon: React.FC<IconProps> = React.memo(({ name, size = 20, className, 'aria-hidden': ariaHiddenProp, ...props }) => {
    
    const LucideIcon = useMemo(() => {
        // Direct lookup is O(1) and safe
        const map: Record<string, React.ElementType> = ICON_MAP;
        const icon = map[name];
        
        // Fallback for case-insensitive matches (less performant but robust)
        if (!icon) {
            const lowerName = name.toLowerCase();
            const key = Object.keys(map).find(k => k.toLowerCase() === lowerName);
            if (key) return map[key];
        }
        
        return icon;
    }, [name]);

    if (!LucideIcon) {
        // In DEV: scream loudly so missing icons can't slip through review.
        // In PROD: graceful invisible fallback so users never see a red box.
        if (import.meta.env?.DEV) {
            console.warn(`[Icon] Missing icon "${name}" — register it in components/ui/Icon.tsx`);
            return (
                <div
                    title={`Missing icon: ${name}`}
                    style={{ width: size, height: size }}
                    className={`inline-flex items-center justify-center bg-red-600 text-white text-[8px] font-black border-2 border-yellow-300 rounded ${className || ''}`}
                >
                    !
                </div>
            );
        }
        return <div style={{ width: size, height: size, background: 'currentColor', opacity: 0.1, borderRadius: 4 }} className={className} />;
    }

    const isExplicitlyLabeled = Boolean(props['aria-label'] || props['aria-labelledby']);
    const ariaHidden = isExplicitlyLabeled ? ariaHiddenProp : (ariaHiddenProp ?? 'true');

    return <LucideIcon size={size as number} className={className} aria-hidden={ariaHidden} {...(props as any)} />;
});
