import newProjectData from './newProjectData.json';
import establishedProjectData from './establishedProjectData.json';

export type AnalyticsDataType = typeof establishedProjectData;
export type AnalyticsNewDataType = typeof newProjectData;

export const getAnalyticsData = (
  isEstablished: boolean = false
): AnalyticsDataType | AnalyticsNewDataType => {
  // For now, we'll use a simple flag to determine which dataset to return
  // In a real implementation, this would be determined by the actual project state
  return isEstablished ? establishedProjectData : newProjectData;
};

// You can also export the types for TypeScript
export type UptimeData = AnalyticsDataType['uptime'];
export type TokensData = AnalyticsDataType['tokens'];
export type ErrorsData = AnalyticsDataType['errors'];
export type LoadData = AnalyticsDataType['load'];
export type CardinalityData = AnalyticsDataType['cardinality'];
