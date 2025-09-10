import { useQuery } from "@tanstack/react-query";
import { 
  mockSystemStatus, 
  mockIntrusionEvents, 
  mockAlerts, 
  mockDroneStatus, 
  mockCommunityMessages,
  mockAnalyticsData
} from "@/lib/mock-data";

export function useSystemStatus() {
  return useQuery({
    queryKey: ["system-status"],
    queryFn: () => Promise.resolve(mockSystemStatus),
    refetchInterval: 5000, 
  });
}

export function useIntrusionEvents() {
  return useQuery({
    queryKey: ["intrusion-events"],
    queryFn: () => Promise.resolve(mockIntrusionEvents),
    refetchInterval: 3000,
  });
}

export function useAlerts() {
  return useQuery({
    queryKey: ["alerts"],
    queryFn: () => Promise.resolve(mockAlerts),
    refetchInterval: 2000,
  });
}

export function useDroneStatus() {
  return useQuery({
    queryKey: ["drone-status"],
    queryFn: () => Promise.resolve(mockDroneStatus),
    refetchInterval: 5000,
  });
}

export function useCommunityMessages() {
  return useQuery({
    queryKey: ["community-messages"],
    queryFn: () => Promise.resolve(mockCommunityMessages),
    refetchInterval: 10000,
  });
}

export function useAnalyticsData() {
  return useQuery({
    queryKey: ["analytics-data"],
    queryFn: () => Promise.resolve(mockAnalyticsData),
    staleTime: 30000,
  });
}
