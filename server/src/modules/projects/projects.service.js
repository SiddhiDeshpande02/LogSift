import mongoose from 'mongoose';
import { AppError } from '../../lib/AppError.js';
import { Anomaly } from '../anomalies/anomaly.model.js';
import { LogEvent } from '../events/logEvent.model.js';
import { IngestBatch } from '../ingest/ingestBatch.model.js';
import { evictMiner } from '../ingest/minerRegistry.js';
import { Template } from '../templates/template.model.js';
import { TemplateBucket } from '../templates/templateBucket.model.js';
import { API_KEY_PATTERN, generateApiKey, hashApiKey } from './apiKey.js';
import { Project, toPublicProject } from './project.model.js';

/** Collections holding per-project data, removed when a project is deleted. */
const PROJECT_DATA = [Template, TemplateBucket, LogEvent, IngestBatch, Anomaly];

/**
 * Filter that matches a project only if it belongs to the owner. A malformed id or another
 * user's project both end in the same 404, so ids cannot be probed.
 * @param {string} ownerId
 * @param {string} projectId
 */
function ownedFilter(ownerId, projectId) {
  if (!mongoose.isValidObjectId(projectId)) throw AppError.notFound('Project not found');
  return { _id: projectId, ownerId };
}

/** Turn a partial settings object into dotted $set paths so untouched settings survive. */
function settingsToSet(settings = {}) {
  return Object.fromEntries(
    Object.entries(settings).map(([key, value]) => [`settings.${key}`, value]),
  );
}

/** @param {string} ownerId */
export async function listProjects(ownerId) {
  const projects = await Project.find({ ownerId }).sort({ createdAt: -1 }).lean();
  return projects.map(toPublicProject);
}

/**
 * @param {string} ownerId
 * @param {{ name: string, settings?: object }} input already validated
 * @returns {Promise<{ project: object, apiKey: string }>} apiKey is shown only this once
 */
export async function createProject(ownerId, { name, settings }) {
  const { key, hash, prefix } = generateApiKey();
  const project = await Project.create({
    ownerId,
    name,
    settings,
    apiKeyHash: hash,
    apiKeyPrefix: prefix,
  });
  return { project: toPublicProject(project), apiKey: key };
}

/**
 * The owner's project as a lean document (with settings and stats), or 404.
 * Used by every project-scoped route as its ownership check.
 * @param {string} ownerId
 * @param {string} projectId
 */
export async function findOwnedProject(ownerId, projectId) {
  const project = await Project.findOne(ownedFilter(ownerId, projectId)).lean();
  if (!project) throw AppError.notFound('Project not found');
  return project;
}

/** @param {string} ownerId @param {string} projectId */
export async function getProject(ownerId, projectId) {
  return toPublicProject(await findOwnedProject(ownerId, projectId));
}

/**
 * @param {string} ownerId
 * @param {string} projectId
 * @param {{ name?: string, settings?: object }} input already validated
 */
export async function updateProject(ownerId, projectId, { name, settings }) {
  const $set = { ...settingsToSet(settings), ...(name !== undefined && { name }) };
  const project = await Project.findOneAndUpdate(
    ownedFilter(ownerId, projectId),
    { $set },
    { new: true, runValidators: true },
  ).lean();
  if (!project) throw AppError.notFound('Project not found');
  return toPublicProject(project);
}

/** @param {string} ownerId @param {string} projectId */
export async function deleteProject(ownerId, projectId) {
  const { deletedCount } = await Project.deleteOne(ownedFilter(ownerId, projectId));
  if (deletedCount === 0) throw AppError.notFound('Project not found');
  evictMiner(projectId);
  // No transactions (single-node MongoDB): if this fails half-way, the orphans are
  // unreachable through the API and expire through their TTL indexes.
  const owned = { projectId: new mongoose.Types.ObjectId(projectId) };
  await Promise.all(PROJECT_DATA.map((model) => model.deleteMany(owned)));
}

/**
 * Replace the key. The old hash is overwritten, so the old key stops working immediately.
 * @returns {Promise<{ project: object, apiKey: string }>}
 */
export async function rotateApiKey(ownerId, projectId) {
  const { key, hash, prefix } = generateApiKey();
  const project = await Project.findOneAndUpdate(
    ownedFilter(ownerId, projectId),
    { $set: { apiKeyHash: hash, apiKeyPrefix: prefix } },
    { new: true },
  ).lean();
  if (!project) throw AppError.notFound('Project not found');
  return { project: toPublicProject(project), apiKey: key };
}

/**
 * Resolve the project that owns an API key, or null. Malformed keys skip the database.
 * @param {string} key
 */
export async function findProjectByApiKey(key) {
  if (!API_KEY_PATTERN.test(key)) return null;
  return Project.findOne({ apiKeyHash: hashApiKey(key) }).lean();
}
