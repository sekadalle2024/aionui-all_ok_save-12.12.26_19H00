import React from 'react';
import { BarChart3, BellRing, BookOpenCheck, Braces, CalendarClock, ClipboardCheck, Code2, Database, FileSearch, FileSpreadsheet, Filter, FolderInput, FolderKey, GitBranch, GitMerge, Globe, Layers, Link2, ListFilter, Mail, MessageSquarePlus, PieChart, Repeat, Send, ShieldCheck, Sigma, Sparkles, Terminal, UploadCloud, Wand2, Zap } from 'lucide-react';

export interface WorkflowDataIconProps {
  iconKey: string;
  className?: string;
}

export const WorkflowDataIcon: React.FC<WorkflowDataIconProps> = ({ iconKey, className = 'h-3.5 w-3.5' }) => {
  switch (iconKey) {
    case 'filter':
      return <Filter className={`${className} text-sky-500`} />;
    case 'list_filter':
      return <ListFilter className={`${className} text-cyan-500`} />;
    case 'sigma':
      return <Sigma className={`${className} text-indigo-500`} />;
    case 'repeat':
      return <Repeat className={`${className} text-violet-500`} />;
    case 'git_merge':
      return <GitMerge className={`${className} text-teal-500`} />;
    case 'code_2':
      return <Code2 className={`${className} text-amber-500`} />;
    case 'database':
      return <Database className={`${className} text-rose-500`} />;
    case 'file_search':
      return <FileSearch className={`${className} text-emerald-500`} />;
    case 'file_spreadsheet':
      return <FileSpreadsheet className={`${className} text-emerald-600 dark:text-emerald-400`} />;
    case 'upload_cloud':
      return <UploadCloud className={`${className} text-blue-500`} />;
    case 'bar_chart_3':
      return <BarChart3 className={`${className} text-fuchsia-500`} />;
    case 'pie_chart':
      return <PieChart className={`${className} text-pink-500`} />;
    case 'message_square_plus':
      return <MessageSquarePlus className={`${className} text-[var(--cp-accent-bg)]`} />;
    case 'book_open_check':
      return <BookOpenCheck className={`${className} text-emerald-600 dark:text-emerald-400`} />;
    case 'git_branch':
      return <GitBranch className={`${className} text-purple-500`} />;
    case 'globe':
      return <Globe className={`${className} text-sky-600 dark:text-sky-400`} />;
    case 'link_2':
      return <Link2 className={`${className} text-cyan-600 dark:text-cyan-400`} />;
    case 'folder_key':
      return <FolderKey className={`${className} text-amber-600 dark:text-amber-400`} />;
    case 'folder_input':
      return <FolderInput className={`${className} text-indigo-600 dark:text-indigo-400`} />;
    case 'sparkles':
      return <Sparkles className={`${className} text-amber-500`} />;
    case 'wand_2':
      return <Wand2 className={`${className} text-violet-500`} />;
    case 'shield_check':
      return <ShieldCheck className={`${className} text-emerald-500`} />;
    case 'send':
      return <Send className={`${className} text-blue-600 dark:text-blue-400`} />;
    case 'layers':
      return <Layers className={`${className} text-violet-600 dark:text-violet-400`} />;
    case 'braces':
      return <Braces className={`${className} text-orange-500`} />;
    case 'zap':
      return <Zap className={`${className} text-amber-500`} />;
    case 'terminal_code':
      return <Terminal className={`${className} text-emerald-500`} />;
    case 'calendar_clock':
      return <CalendarClock className={`${className} text-indigo-500`} />;
    case 'bell_ring':
      return <BellRing className={`${className} text-orange-500`} />;
    case 'mail':
      return <Mail className={`${className} text-sky-500`} />;
    case 'clipboard_check':
      return <ClipboardCheck className={`${className} text-emerald-600 dark:text-emerald-400`} />;
    default:
      return <Database className={`${className} text-[var(--cp-accent-bg)]`} />;
  }
};

export default WorkflowDataIcon;
