import type { RequestHandler } from 'express';
import { AUTH_REQUIRED, HttpError } from '../../utils/httpError.js';
import { exportTripBackup, importTripBackup } from './backup.service.js';
import type { TripBackup } from './backup.validation.js';

export const downloadBackup: RequestHandler = async (req, res) => {
  if (!req.user || !req.tripMember) throw new HttpError(401, AUTH_REQUIRED);
  const backup = await exportTripBackup(req.tripMember.tripId, req.user.id);
  res.setHeader('Content-Disposition', `attachment; filename="hagiangwiki-${backup.exportedAt.slice(0, 10)}.json"`);
  res.json(backup);
};

export const restoreBackup: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, AUTH_REQUIRED);
  const trip = await importTripBackup(req.body as TripBackup, req.user, req.transaction);
  res.status(201).json(trip);
};
