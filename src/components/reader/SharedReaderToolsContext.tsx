import React, { createContext, useContext, useMemo, useState } from 'react';

import type { EraserTarget } from '../../features/ink/eraserHitTest';

export type SharedDragToolMode = 'none' | 'ocr' | 'snip-card';
export type SharedInkTool = 'pen' | 'highlighter' | 'eraser';
export type SharedSnipMode = 'image' | 'occlusion' | 'excerpt';

export interface SharedReaderToolsValue {
  writingMode: boolean;
  setWritingMode: React.Dispatch<React.SetStateAction<boolean>>;
  inkTool: SharedInkTool;
  setInkTool: React.Dispatch<React.SetStateAction<SharedInkTool>>;
  eraserTarget: EraserTarget;
  setEraserTarget: React.Dispatch<React.SetStateAction<EraserTarget>>;
  dragMode: SharedDragToolMode;
  setDragMode: React.Dispatch<React.SetStateAction<SharedDragToolMode>>;
  preferredSnipMode: SharedSnipMode;
  setPreferredSnipMode: React.Dispatch<React.SetStateAction<SharedSnipMode>>;
  userChoseSelect: boolean;
  setUserChoseSelect: React.Dispatch<React.SetStateAction<boolean>>;
  cropPanelOpen: boolean;
  setCropPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  toolbarPortalEl: HTMLDivElement | null;
}

const SharedReaderToolsContext = createContext<SharedReaderToolsValue | null>(null);

interface SharedReaderToolsProviderProps {
  toolbarPortalEl: HTMLDivElement | null;
  children: React.ReactNode;
}

export const SharedReaderToolsProvider: React.FC<SharedReaderToolsProviderProps> = ({
  toolbarPortalEl,
  children,
}) => {
  const [writingMode, setWritingMode] = useState(false);
  const [inkTool, setInkTool] = useState<SharedInkTool>('pen');
  const [eraserTarget, setEraserTarget] = useState<EraserTarget>('all');
  const [dragMode, setDragMode] = useState<SharedDragToolMode>('none');
  const [preferredSnipMode, setPreferredSnipMode] = useState<SharedSnipMode>('image');
  const [userChoseSelect, setUserChoseSelect] = useState(false);
  const [cropPanelOpen, setCropPanelOpen] = useState(false);

  const value = useMemo<SharedReaderToolsValue>(
    () => ({
      writingMode,
      setWritingMode,
      inkTool,
      setInkTool,
      eraserTarget,
      setEraserTarget,
      dragMode,
      setDragMode,
      preferredSnipMode,
      setPreferredSnipMode,
      userChoseSelect,
      setUserChoseSelect,
      cropPanelOpen,
      setCropPanelOpen,
      toolbarPortalEl,
    }),
    [
      writingMode,
      inkTool,
      eraserTarget,
      dragMode,
      preferredSnipMode,
      userChoseSelect,
      cropPanelOpen,
      toolbarPortalEl,
    ]
  );

  return (
    <SharedReaderToolsContext.Provider value={value}>
      {children}
    </SharedReaderToolsContext.Provider>
  );
};

export function useSharedReaderTools(): SharedReaderToolsValue | null {
  return useContext(SharedReaderToolsContext);
}
