import React, { createContext, useContext, useState } from 'react';
import { RouteItem } from '../../modules/map-routes/components/RouteCard';
import { Landmark } from '../types/landmark.types';

interface RoutesContextType {
    pickedRoutes: RouteItem[];
    setPickedRoutes: React.Dispatch<React.SetStateAction<RouteItem[]>>;
    customWaypoints: Landmark[];
    setCustomWaypoints: React.Dispatch<React.SetStateAction<Landmark[]>>;
    isOptimalMode: boolean;
    setIsOptimalMode: React.Dispatch<React.SetStateAction<boolean>>;
}

const RoutesContext = createContext<RoutesContextType | undefined>(undefined);

export const RoutesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [pickedRoutes, setPickedRoutes] = useState<RouteItem[]>([]);
    const [customWaypoints, setCustomWaypoints] = useState<Landmark[]>([]);
    const [isOptimalMode, setIsOptimalMode] = useState<boolean>(false);

    return (
        <RoutesContext.Provider
            value={{
                pickedRoutes,
                setPickedRoutes,
                customWaypoints,
                setCustomWaypoints,
                isOptimalMode,
                setIsOptimalMode,
            }}
        >
            {children}
        </RoutesContext.Provider>
    );
};

export const useRoutes = (): RoutesContextType => {
    const context = useContext(RoutesContext);
    if (!context) {
        throw new Error('useRoutes має використовуватися всередині RoutesProvider');
    }
    return context;
};