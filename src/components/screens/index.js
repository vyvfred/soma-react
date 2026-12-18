import CongesScreen from './CongesScreen.jsx';
// Registre des écrans migrés. Clé = identifiant de panneau (voir config/panels.js).
// Les panneaux absents de ce registre retombent sur le PlaceholderPanel : c'est
// ainsi que la migration progresse écran par écran, sans jamais casser la coquille.
import AideScreen from './AideScreen.jsx';
import SyntheseScreen from './SyntheseScreen.jsx';
import PrevisionnelScreen from './PrevisionnelScreen.jsx';
import ObjectifScreen from './ObjectifScreen.jsx';
import EquipeScreen from './EquipeScreen.jsx';
import PresenceScreen from './PresenceScreen.jsx';
import CgDashScreen from './CgDashScreen.jsx';
import ComparativeScreen from './ComparativeScreen.jsx';
import ConsolidationScreen from './ConsolidationScreen.jsx';
import ValidationScreen from './ValidationScreen.jsx';
import RefAgencesScreen from './RefAgencesScreen.jsx';
import ChargesCgScreen from './ChargesCgScreen.jsx';
import ControleScreen from './ControleScreen.jsx';
import GraphiquesScreen from './GraphiquesScreen.jsx';
import PeriodesScreen from './PeriodesScreen.jsx';
import JustifScreen from './JustifScreen.jsx';
import AdminScreen from './AdminScreen.jsx';
import RefsScreen from './RefsScreen.jsx';
import CalScreen from './CalScreen.jsx';
import AffectationScreen from './AffectationScreen.jsx';
import VariablesDecScreen from './VariablesDecScreen.jsx';
import SaisieDRScreen from './SaisieDRScreen.jsx';
import ChargesREXScreen from './ChargesREXScreen.jsx';
import JournalScreen from './JournalScreen.jsx';
import SuiviREXScreen from './SuiviREXScreen.jsx';
import ReperesScreen from './ReperesScreen.jsx';
import AuteursScreen from './AuteursScreen.jsx';
import SuiviValidationScreen from './SuiviValidationScreen.jsx';
import EvolutionScreen from './EvolutionScreen.jsx';

function PrevisionnelCgScreen() { return PrevisionnelScreen({ vueCG: true }); }

export const SCREENS = {
  suivivalidation: SuiviValidationScreen,
  auteurs: AuteursScreen,
  evolution: EvolutionScreen,
  aide: AideScreen,
  finance: SyntheseScreen,
  previsionnel: PrevisionnelScreen,
  objectif: ObjectifScreen,
  team: EquipeScreen,
  rh: PresenceScreen,
  charges: ChargesREXScreen,
  cgdash: CgDashScreen,
  comparative: ComparativeScreen,
  consolidation: ConsolidationScreen,
  validation: ValidationScreen,
  refagences: RefAgencesScreen,
  rex: PrevisionnelCgScreen,
  cg: ChargesCgScreen,
  affectation: AffectationScreen,
  controle: ControleScreen,
  graphiques: GraphiquesScreen,
  periodes: PeriodesScreen,
  justif: JustifScreen,
  admin: AdminScreen,
  journal: JournalScreen,
  suivi: SuiviREXScreen,
  refs: RefsScreen,
  cal: CalScreen,
  variablesdec: VariablesDecScreen,
  saisie: SaisieDRScreen,
  reperes: ReperesScreen,
  conges: CongesScreen
};

export function screenFor(panelId) {
  return SCREENS[panelId] || null;
}
