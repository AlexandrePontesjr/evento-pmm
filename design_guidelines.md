# Design Guidelines: Sorteio-PMM (Employee Lottery Application)

## Design Approach
**System**: Material Design-inspired with custom lottery experience
**Rationale**: Utility-focused application requiring clear data presentation, intuitive workflows, and one standout moment of visual excitement during the lottery draw.

## Core Design Principles
1. **Functional Clarity**: Every screen has a clear purpose and next action
2. **Lottery Theater**: The draw moment is visually exciting and builds anticipation
3. **Data Transparency**: Participants and winners are always clearly visible
4. **Progressive Workflow**: Guide users through upload → draw → results seamlessly

## Typography
- **Primary Font**: Inter (Google Fonts)
- **Display/Headers**: 2xl to 4xl, font-semibold to font-bold
- **Body Text**: base to lg, font-normal
- **Data/Numbers**: font-mono for participant numbers, font-medium
- **Hierarchy**: Large bold headers for stages, clear labels for all data

## Layout System
**Spacing Units**: Tailwind 4, 6, 8, 12, 16 for consistent rhythm
- Component padding: p-6 to p-8
- Section spacing: space-y-6 to space-y-8
- Card gaps: gap-4 to gap-6

**Container Strategy**:
- Max-width: max-w-6xl for main content
- Full-width lottery animation section during draw
- Sidebar layout for participant/winner lists (2-column split on desktop)

## Component Library

### Upload Section
- Large dropzone with dashed border and upload icon
- File requirements clearly stated (CSV, 2 columns: número, participante)
- Preview table showing parsed participants after upload
- Participant count badge prominently displayed

### Participant Management
- Scrollable list/table of loaded participants
- Two-column display: participant number + name
- Total count indicator
- Clear visual separation from winners list

### Lottery Draw Interface
**Pre-Draw State**:
- Centered "Iniciar Sorteio" button (large, prominent)
- Participant count reminder

**During Draw Animation**:
- Full-screen or large centered animation area
- Rapid cycling through participant names (slot machine effect)
- Dramatic slow-down before revealing winner
- Particle/confetti burst on winner reveal
- Winner card with enlarged name and number

**Post-Draw State**:
- "Próximo Sorteio" button to continue
- "Finalizar Sorteio" button clearly visible

### Winner Display
- Dedicated winners section (sidebar or panel)
- Sequential list showing order of selection
- Visual distinction from remaining participants (cards with accent treatment)
- Running count of winners selected

### Final Report View
- Two-column comparison: Vencedores | Não Sorteados
- Export button for CSV download
- Print-friendly layout option
- Summary statistics (total participants, winners selected, remaining)

## Interaction Patterns
- Single primary action per screen (upload → start → draw → finalize)
- Disabled states for buttons until prerequisites met
- Loading states for CSV parsing
- Success confirmations after each draw
- Modal or full-screen overlay for lottery animation to focus attention

## Visual Hierarchy
1. Current action button (largest, most prominent)
2. Lottery animation area (when active)
3. Winners list (persistent visibility)
4. Participant list (reference information)
5. Secondary actions (finalize, export)

## Responsive Behavior
- **Desktop**: 2-column layout (participants left, winners right, animation center-overlay)
- **Tablet**: Stacked layout with collapsible sections
- **Mobile**: Single column, accordion-style sections, full-screen lottery animation

## Critical Success Factors
- CSV upload must feel effortless with clear error messaging
- Lottery animation creates genuine anticipation (2-4 second build-up)
- Winners are celebrated individually with visual fanfare
- Final report is comprehensive and exportable
- User never loses track of where they are in the process