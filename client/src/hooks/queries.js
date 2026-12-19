import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { anomalies, mine, projects, stats, templates } from '../api/endpoints.js';

/** Live screens poll every 10 s, so new templates and anomalies appear without a reload. */
const LIVE = { refetchInterval: 10_000 };

export const useProjects = () => useQuery({ queryKey: ['projects'], queryFn: projects.list });

export const useProject = (id) =>
  useQuery({ queryKey: ['project', id], queryFn: () => projects.get(id) });

export const useOverview = (id, range) =>
  useQuery({
    queryKey: ['overview', id, range],
    queryFn: () => stats.overview(id, range),
    placeholderData: keepPreviousData,
    ...LIVE,
  });

export const useTemplates = (id, params) =>
  useQuery({
    queryKey: ['templates', id, params],
    queryFn: () => templates.list(id, params),
    placeholderData: keepPreviousData,
    ...LIVE,
  });

export const useTemplate = (id, tid) =>
  useQuery({ queryKey: ['template', id, tid], queryFn: () => templates.get(id, tid), ...LIVE });

export const useTimeline = (id, tid, range) =>
  useQuery({
    queryKey: ['timeline', id, tid, range],
    queryFn: () => templates.timeline(id, tid, range),
    placeholderData: keepPreviousData,
    ...LIVE,
  });

export const useTemplateEvents = (id, tid) =>
  useInfiniteQuery({
    queryKey: ['events', id, tid],
    queryFn: ({ pageParam }) => templates.events(id, tid, { limit: 20, cursor: pageParam }),
    initialPageParam: undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

export const useAnomalies = (id, params) =>
  useQuery({
    queryKey: ['anomalies', id, params],
    queryFn: () => anomalies.list(id, params),
    placeholderData: keepPreviousData,
    ...LIVE,
  });

/** Mutation that refreshes the given query keys when it succeeds. */
function useInvalidatingMutation(mutationFn, keys) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey }))),
  });
}

export const useCreateProject = () => useInvalidatingMutation(projects.create, [['projects']]);

export const useUpdateProject = (id) =>
  useInvalidatingMutation((body) => projects.update(id, body), [['project', id], ['projects']]);

export const useRotateKey = (id) =>
  useInvalidatingMutation(() => projects.rotateKey(id), [['project', id], ['projects']]);

export const useDeleteProject = () => useInvalidatingMutation(projects.remove, [['projects']]);

export const useUpdateAnomaly = (id) =>
  useInvalidatingMutation(
    ({ aid, status }) => anomalies.update(id, aid, status),
    [
      ['anomalies', id],
      ['overview', id],
    ],
  );

export const usePreview = () => useMutation({ mutationFn: mine.preview });
