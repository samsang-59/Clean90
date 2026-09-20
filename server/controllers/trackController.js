// Controller — bridges HTTP req/res to the track service. [P2]
import { getTracksOverview } from '../services/trackService.js';

export function listTracks(req, res) {
  res.json(getTracksOverview());
}
