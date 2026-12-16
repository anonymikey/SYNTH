const I = (d) => function Icon(p) {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>{d}</svg>;
};
export const Chat = I(<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />);
export const Build = I(<><path d="m8 8-5 4 5 4" /><path d="m16 8 5 4-5 4" /><path d="m14 5-4 14" /></>);
export const Img = I(<><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="1.6" /><path d="m21 16-5-5-8 8" /></>);
export const Up = I(<><path d="M12 19V5" /><path d="m5 12 7-7 7 7" /></>);
export const Stop = I(<rect x="6" y="6" width="12" height="12" rx="2" />);
export const Mic = I(<><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8" /></>);
export const Monitor = I(<><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>);
export const Tablet = I(<><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M11 18h2" /></>);
export const Phone = I(<><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></>);
export const Download = I(<><path d="M12 4v11" /><path d="m7 11 5 5 5-5" /><path d="M5 20h14" /></>);
export const Plus = I(<><path d="M12 5v14M5 12h14" /></>);
export const Globe = I(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>);
export const Flask = I(<><path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3" /><path d="M7 15h10" /></>);
export const Arrow = I(<><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>);
export const Menu = I(<path d="M4 7h16M4 12h16M4 17h16" />);
export const Close = I(<path d="M6 6l12 12M18 6 6 18" />);
export const Pin = I(<><path d="M12 17v5" /><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" /></>);
export const Panel = I(<><rect x="3" y="3" width="18" height="18" rx="4.5" /><rect x="9" y="7" width="6" height="10" rx="1.6" /></>);
export const Refresh = I(<><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" /><path d="M8 16H3v5" /></>);
export const Open = I(<><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></>);
export const Copy = I(<><rect x="8" y="8" width="14" height="14" rx="2" /><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" /></>);
export const ThumbsUp = I(<><path d="M7 10v11H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z" /><path d="M7 10 12 3a2 2 0 0 1 3 2l-1 5h5a3 3 0 0 1 3 4l-2 6a2 2 0 0 1-2 1H7" /></>);
export const ThumbsDown = I(<><path d="M7 14V3H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2z" /><path d="m7 14 5 7a2 2 0 0 0 3-2l-1-5h5a3 3 0 0 0 3-4l-2-6a2 2 0 0 0-2-1H7" /></>);
export const Volume = I(<><path d="M11 5 6 9H3v6h3l5 4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></>);
export const Share = I(<><path d="M12 16V3" /><path d="m7 8 5-5 5 5" /><path d="M5 13v7h14v-7" /></>);
export const Pause = I(<><path d="M8 5v14M16 5v14" /></>);
export const Play = I(<path d="m7 4 13 8-13 8z" />);
export const More = I(<><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>);
export const Send = I(<><path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z" /><path d="m21.854 2.147-10.94 10.939" /></>);
export const Edit = I(<><path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" /></>);
export const FilePlus = I(<><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" /><path d="M14 2v6h6" /><path d="M12 18v-6" /><path d="M9 15h6" /></>);
export const FolderPlus = I(<><path d="M12 10v6" /><path d="M9 13h6" /><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" /></>);
export const Folder = I(<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />);
export const FileIcon = I(<><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" /><path d="M14 2v6h6" /></>);
export const Search = I(<><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></>);
export const Chevron = I(<path d="m9 18 6-6-6-6" />);
export const Trash = I(<><path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /><path d="M10 11v6M14 11v6" /></>);
export const Check = I(<path d="M20 6 9 17l-5-5" />);
export const ArrowDown = I(<><path d="M12 5v14" /><path d="m19 12-7 7-7-7" /></>);
export const ArrowLeft = I(<><path d="m12 19-7-7 7-7" /><path d="M19 12H5" /></>);
export const Wrench = I(<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />);
export const Settings = I(<><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1a1.7 1.7 0 0 1-2.4 2.4l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a1.7 1.7 0 0 1-3.4 0v-.2a1.7 1.7 0 0 0-2.9-1.2l-.1.1a1.7 1.7 0 0 1-2.4-2.4l.1-.1A1.7 1.7 0 0 0 4.2 12h-.2a1.7 1.7 0 0 1 0-3.4h.2a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a1.7 1.7 0 0 1 2.4-2.4l.1.1a1.7 1.7 0 0 0 2.9-1.2v-.2a1.7 1.7 0 0 1 3.4 0v.2a1.7 1.7 0 0 0 2.9 1.2l.1-.1a1.7 1.7 0 0 1 2.4 2.4l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a1.7 1.7 0 0 1 0 3.4h-.2a1.7 1.7 0 0 0-1.2 2.9z" transform="translate(-1 -1) scale(1.08)" /></>);

export const Sparkles = I(<><path d="M12 3.2l1.9 4.7 4.7 1.9-4.7 1.9L12 16.4l-1.9-4.7L5.4 9.8l4.7-1.9z" /><path d="M18.2 15.2l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" /><path d="M5.2 3.4l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5L3.1 5.5l1.5-.6z" /></>);
export const Terminal = I(<><rect x="2.5" y="4" width="19" height="16" rx="3" /><path d="m7 9.5 3 2.5-3 2.5" /><path d="M13 15h4" /></>);
export const MessagePlus = I(<><path d="M21 11.5a8 8 0 0 1-8 8H8.5L4 22.5V18a8 8 0 0 1 8.5-14 8 8 0 0 1 8.5 7.5z" /><path d="M12 8.5v6M9 11.5h6" /></>);
export const Palette = I(<><path d="M12 3a9 9 0 1 0 0 18h1.4a2.4 2.4 0 0 0 0-4.8H13a2 2 0 0 1 0-4h4a4 4 0 0 0 4-4A5 5 0 0 0 16 3z" /><circle cx="7.6" cy="10.6" r="1" /><circle cx="10" cy="7.2" r="1" /><circle cx="14.4" cy="7.2" r="1" /></>);
export const Puzzle = I(<path d="M9.2 3.5a2 2 0 0 1 4 0V5h2.3A1.5 1.5 0 0 1 17 6.5V9h1.5a2 2 0 0 1 0 4H17v2.5a1.5 1.5 0 0 1-1.5 1.5h-2.3v1.5a2 2 0 0 1-4 0V17H6.5A1.5 1.5 0 0 1 5 15.5V13H3.5a2 2 0 0 1 0-4H5V6.5A1.5 1.5 0 0 1 6.5 5h2.7z" />);
export const Plug = I(<><path d="M9 3v5M15 3v5" /><path d="M6 8h12v3a6 6 0 0 1-12 0z" /><path d="M12 17v4" /></>);
export const BookOpen = I(<><path d="M12 6.5C10.5 5 8.5 4.5 4 4.5v13c4.5 0 6.5.5 8 2 1.5-1.5 3.5-2 8-2v-13c-4.5 0-6.5.5-8 2z" /><path d="M12 6.5v13" /></>);
export const GraduationCap = I(<><path d="m2.5 8.5 9.5-4 9.5 4-9.5 4z" /><path d="M6.5 10.6V16c0 1.7 2.5 3 5.5 3s5.5-1.3 5.5-3v-5.4" /><path d="M21.5 8.5v5" /></>);
export const Activity = I(<path d="M3 12h3.4l2.6-7 4 14 2.6-7H21" />);
export const Mail = I(<><rect x="2.5" y="5" width="19" height="14" rx="3" /><path d="m3.6 7.2 8.4 5.8 8.4-5.8" /></>);
export const Home = I(<><path d="m3 10.5 9-7 9 7" /><path d="M5.6 9.4V20h12.8V9.4" /><path d="M10 20v-5h4v5" /></>);
export const Star = I(<path d="m12 3.6 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 10l6.1-.9z" />);
export const Lock = I(<><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" /></>);
export const Command = I(<><path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z" /></>);
export const ArrowUpRight = I(<><path d="M7 17 17 7" /><path d="M8 7h9v9" /></>);
export const Layers = I(<><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /></>);
export const LogOut = I(<><path d="M10 17l5-5-5-5" /><path d="M15 12H3" /><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" /></>);

export const GitHubMark = ({ size = 20, className }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className={className} fill="currentColor" aria-hidden="true" focusable="false">
    <path d="M12 1C5.923 1 1 5.923 1 12c0 4.867 3.149 8.979 7.521 10.436.55.096.756-.233.756-.522 0-.262-.013-1.128-.013-2.049-2.764.509-3.479-.674-3.699-1.292-.124-.317-.66-1.293-1.127-1.554-.385-.207-.936-.716-.014-.729.866-.014 1.485.797 1.691 1.128.99 1.663 2.571 1.196 3.204.907.096-.715.385-1.196.701-1.471-2.448-.275-5.005-1.224-5.005-5.432 0-1.196.426-2.186 1.128-2.956-.11-.275-.495-1.402.11-2.915 0 0 .921-.288 3.025 1.128a10.193 10.193 0 0 1 2.75-.371c.936 0 1.871.123 2.75.371 2.104-1.43 3.025-1.128 3.025-1.128.605 1.513.22 2.64.11 2.915.701.77 1.127 1.747 1.127 2.956 0 4.222-2.571 5.157-5.019 5.432.399.344.743 1.004.743 2.035 0 1.471-.014 2.654-.014 3.025 0 .289.206.632.77.522C18.851 20.979 22 16.854 22 12c0-6.077-4.923-11-11-11Z" />
  </svg>
);
