import type { AnalyticsOverviewDto, AnalyticsRange } from '@solva/shared';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/apiClient.js';
import { getTodayIsoDate } from '../../lib/dateUtils.js';
import { queryKeys } from '../../lib/queryKeys.js';

export function useAnalyticsOverview(range: AnalyticsRange) {
  const today = getTodayIsoDate();
  const tzOffset = new Date().getTimezoneOffset();

  return useQuery({
    queryKey: [...queryKeys.analytics(range), today, tzOffset],
    queryFn: () =>
      apiRequest<AnalyticsOverviewDto>(
        `/analytics/overview?range=${encodeURIComponent(range)}&today=${encodeURIComponent(today)}&tzOffset=${encodeURIComponent(String(tzOffset))}`,
      ),
  });
}
