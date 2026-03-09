import { Fragment } from 'react'

import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ViewportPortal,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { statusLabels, type ShipmentStatus } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { Package } from "lucide-react"

const nodeWidth = 80
const nodeHeight = 80
const anchorGap = 22
const nodeSpacing = 125;

const graphStatuses: ShipmentStatus[] = [
  'created',
  'pickup_scheduled',
  'picked_up',
  'in_transit',
  'out_for_delivery',
  'cancelled',
  'returned',
  'delayed',
  'delivery_failed',
  'delivered',
]

const terminalStatuses = new Set<ShipmentStatus>(['delivered', 'returned', 'cancelled'])

type AnchorSide = 'left' | 'right' | 'top' | 'bottom'
type GraphPoint = {
  x: number
  y: number
}

type GraphEdge = {
  from: ShipmentStatus
  to: ShipmentStatus
  routePoints?: GraphPoint[]
}

type ShipmentGraphNodeData = {
  status: ShipmentStatus
  count: number
}

type ShipmentGraphEdgeData = {
  routePoints?: GraphPoint[]
}

type ShipmentGraphNode = Node<ShipmentGraphNodeData, 'shipment-status'>
type ShipmentGraphEdge = Edge<ShipmentGraphEdgeData, 'shipment-status-edge'>

const graphHandleSides = ['top', 'right', 'bottom', 'left'] as const satisfies readonly AnchorSide[]

const anchorPositions: Record<AnchorSide, Position> = {
  left: Position.Left,
  right: Position.Right,
  top: Position.Top,
  bottom: Position.Bottom,
}

const graphNodePositions: Record<ShipmentStatus, GraphPoint> = {
  created: { x: 0, y: nodeSpacing },
  pickup_scheduled: { x: nodeSpacing, y: nodeSpacing },
  picked_up: { x: nodeSpacing * 2, y: nodeSpacing * 2 },
  in_transit: { x: nodeSpacing * 3, y: nodeSpacing * 3 },
  out_for_delivery: { x: nodeSpacing * 4, y: nodeSpacing * 4 },
  cancelled: { x: 0, y: nodeSpacing * 5 },
  returned: { x: nodeSpacing, y: nodeSpacing * 4 },
  delayed: { x: nodeSpacing * 4, y: nodeSpacing * 2 },
  delivery_failed: { x: nodeSpacing * 3, y: nodeSpacing * 4 },
  delivered: { x: nodeSpacing * 4, y: nodeSpacing * 5 },
}

function point(x: number, y: number): GraphPoint {
  return { x, y }
}

function centerX(status: ShipmentStatus) {
  return graphNodePositions[status].x + nodeWidth / 2
}

function centerY(status: ShipmentStatus) {
  return graphNodePositions[status].y + nodeHeight / 2
}

function leftX(status: ShipmentStatus) {
  return graphNodePositions[status].x
}

function rightX(status: ShipmentStatus) {
  return graphNodePositions[status].x + nodeWidth
}

function topY(status: ShipmentStatus) {
  return graphNodePositions[status].y
}

function bottomY(status: ShipmentStatus) {
  return graphNodePositions[status].y + nodeHeight
}

const graphEdges: GraphEdge[] = [
  {
    from: 'created',
    to: 'pickup_scheduled',
    routePoints: [
      point(rightX('created'), centerY('created')),
      point(leftX('pickup_scheduled'), centerY('pickup_scheduled')),
    ],
  },
  {
    from: 'created',
    to: 'cancelled',
    routePoints: [
      point(centerX('created') - anchorGap, bottomY('created')),
      point(centerX('cancelled') - anchorGap, topY('cancelled')),
    ],
  },
  {
    from: 'pickup_scheduled',
    to: 'picked_up',
    routePoints: [
      point(rightX('pickup_scheduled'), centerY('pickup_scheduled')),
      point(centerX('picked_up'), centerY('pickup_scheduled')),
      point(centerX('picked_up'), topY('picked_up')),
    ],
  },
  {
    from: 'pickup_scheduled',
    to: 'cancelled',
    routePoints: [
      point(centerX('pickup_scheduled'), bottomY('pickup_scheduled')),
      point(centerX('pickup_scheduled'), topY('picked_up') - anchorGap),
      point(centerX('created') + anchorGap, topY('picked_up') - anchorGap),
      point(centerX('created') + anchorGap, topY('cancelled')),
    ],
  },
  {
    from: 'picked_up',
    to: 'in_transit',
    routePoints: [
      point(rightX('picked_up'), centerY('picked_up') + anchorGap),
      point(centerX('in_transit'), centerY('picked_up') + anchorGap),
      point(centerX('in_transit'), topY('in_transit')),
    ],
  },
  {
    from: 'picked_up',
    to: 'returned',
    routePoints: [
      point(leftX('picked_up'), centerY('picked_up')),
      point(centerX('returned') - anchorGap, centerY('picked_up')),
      point(centerX('returned') - anchorGap, topY('returned')),
    ],
  },
  {
    from: 'picked_up',
    to: 'delayed',
    routePoints: [
      point(rightX('picked_up'), centerY('picked_up') - anchorGap),
      point(leftX('delayed'), centerY('delayed') - anchorGap),
    ],
  },
  {
    from: 'in_transit',
    to: 'out_for_delivery',
    routePoints: [
      point(rightX('in_transit'), centerY('in_transit') + anchorGap),
      point(centerX('out_for_delivery'), centerY('in_transit') + anchorGap),
      point(centerX('out_for_delivery'), topY('out_for_delivery')),
    ],
  },
  {
    from: 'in_transit',
    to: 'returned',
    routePoints: [
      point(leftX('in_transit'), centerY('in_transit')),
      point(centerX('returned'), centerY('in_transit')),
      point(centerX('returned'), topY('returned')),
    ],
  },
  {
    from: 'in_transit',
    to: 'delayed',
    routePoints: [
      point(rightX('in_transit'), centerY('in_transit')),
      point(centerX('delayed'), centerY('in_transit')),
      point(centerX('delayed'), bottomY('delayed')),
    ],
  },
  {
    from: 'out_for_delivery',
    to: 'returned',
    routePoints: [
      point(centerX('out_for_delivery') - anchorGap, topY('out_for_delivery')),
      point(centerX('out_for_delivery') - anchorGap, topY('out_for_delivery') - anchorGap),
      point(centerX('returned') + anchorGap, topY('returned') - anchorGap),
      point(centerX('returned') + anchorGap, topY('returned')),
    ],
  },
  {
    from: 'out_for_delivery',
    to: 'delayed',
    routePoints: [
      point(centerX('out_for_delivery') + anchorGap, topY('out_for_delivery')),
      point(centerX('delayed') + anchorGap, bottomY('delayed')),
    ],
  },
  {
    from: 'out_for_delivery',
    to: 'delivery_failed',
    routePoints: [
      point(leftX('out_for_delivery'), centerY('out_for_delivery') - anchorGap),
      point(rightX('delivery_failed'), centerY('delivery_failed') - anchorGap),
    ],
  },
  {
    from: 'out_for_delivery',
    to: 'delivered',
    routePoints: [
      point(centerX('out_for_delivery') + anchorGap, bottomY('out_for_delivery')),
      point(centerX('delivered') + anchorGap, topY('delivered')),
    ],
  },
  {
    from: 'delayed',
    to: 'in_transit',
    routePoints: [
      point(centerX('delayed') - anchorGap, bottomY('delayed')),
      point(centerX('delayed') - anchorGap, centerY('in_transit') - anchorGap),
      point(rightX('in_transit'), centerY('in_transit') - anchorGap),
    ],
  },
  {
    from: 'delayed',
    to: 'out_for_delivery',
    routePoints: [
      point(rightX('delayed'), centerY('delayed') + anchorGap),
      point(rightX('delayed') + anchorGap, centerY('delayed') + anchorGap),
      point(rightX('out_for_delivery') + anchorGap, centerY('out_for_delivery')),
      point(rightX('out_for_delivery'), centerY('out_for_delivery')),
    ],
  },
  {
    from: 'delayed',
    to: 'delivery_failed',
    routePoints: [
      point(rightX('delayed'), centerY('delayed')),
      point(rightX('delayed') + anchorGap * 2, centerY('delayed')),
      point(rightX('delayed') + anchorGap * 2, bottomY('delivered') + anchorGap),
      point(centerX('delivery_failed') + anchorGap, bottomY('delivered') + anchorGap),
      point(centerX('delivery_failed') + anchorGap, bottomY('delivery_failed')),
    ],
  },
  {
    from: 'delayed',
    to: 'cancelled',
    routePoints: [
      point(rightX('delayed'), centerY('delayed') - anchorGap),
      point(rightX('delayed') + anchorGap * 3, centerY('delayed') - anchorGap),
      point(rightX('delayed') + anchorGap * 3, bottomY('delivered') + anchorGap * 2),
      point(centerX('cancelled'), bottomY('delivered') + anchorGap * 2),
      point(centerX('cancelled'), bottomY('cancelled')),
    ],
  },
  {
    from: 'delivery_failed',
    to: 'out_for_delivery',
    routePoints: [
      point(rightX('delivery_failed'), centerY('delivery_failed') + anchorGap),
      point(leftX('out_for_delivery'), centerY('out_for_delivery') + anchorGap),
    ],
  },
  {
    from: 'delivery_failed',
    to: 'returned',
    routePoints: [
      point(leftX('delivery_failed'), centerY('delivery_failed')),
      point(rightX('returned'), centerY('returned')),
    ],
  },
  {
    from: 'delivery_failed',
    to: 'cancelled',
    routePoints: [
      point(centerX('delivery_failed') - anchorGap, bottomY('delivery_failed')),
      point(centerX('delivery_failed') - anchorGap, centerY('cancelled')),
      point(rightX('cancelled'), centerY('cancelled')),
    ],
  },
]
const graphEdgeLookup = new Map(
  graphEdges.map((edge) => [`${edge.from}:${edge.to}`, edge] as const),
)

const graphMarkerColor = 'rgba(71, 85, 105, 0.52)'

const graphStageClassName = cn(
  'w-full h-[700px] relative isolate overflow-hidden rounded-lg border border-slate-400/20',
  'bg-emerald-50',
  'shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]',
  'before:pointer-events-none before:absolute before:inset-0 before:z-0',
  'before:bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.75),transparent_32%),linear-gradient(180deg,rgba(255,255,255,0.22),transparent_55%)]',
  '[&>*]:relative [&>*]:z-[1]',
)

const graphFlowClassName = cn(
  'bg-transparent',
  '[&_.react-flow__pane]:cursor-grab',
  '[&_.react-flow__node]:border-0 [&_.react-flow__node]:bg-transparent [&_.react-flow__node]:p-0 [&_.react-flow__node]:shadow-none',
  '[&_.react-flow__node:focus]:outline-none [&_.react-flow__node:focus-visible]:outline-none',
  '[&_.react-flow__background]:opacity-85',
  '[&_.react-flow__attribution]:rounded-full [&_.react-flow__attribution]:bg-white/90 [&_.react-flow__attribution]:text-slate-500',
  '[&_.react-flow__attribution]:shadow-[0_10px_18px_-16px_rgba(15,23,42,0.32)]',
)

const graphControlsClassName = cn(
  'overflow-hidden rounded-2xl border border-slate-400/20 bg-white/90',
  'shadow-[0_16px_32px_-26px_rgba(15,23,42,0.4)] backdrop-blur-[14px]',
  '[&_button]:h-[34px] [&_button]:w-[34px] [&_button]:border-b-slate-400/20',
  '[&_button]:bg-transparent [&_button]:text-slate-900',
  '[&_button:hover]:bg-slate-200/70',
  '[&_svg]:max-h-4 [&_svg]:max-w-4 [&_svg]:fill-current',
)

const graphTokenClassName = cn(
  'pointer-events-none absolute z-[2] inline-flex size-10 items-center justify-center rounded-full',
  'bg-mist-800',
  'text-white shadow-[0_14px_24px_-18px_rgba(2,132,199,0.85),0_0_0_1px_rgba(255,255,255,0.08)]',
)
const graphTokenRadius = 20

function sourceHandleId(side: AnchorSide) {
  return `source-${side}`
}

function targetHandleId(side: AnchorSide) {
  return `target-${side}`
}

function nodeCenter(status: ShipmentStatus): GraphPoint {
  return {
    x: centerX(status),
    y: centerY(status),
  }
}

function pointSideForStatus(status: ShipmentStatus, currentPoint: GraphPoint): AnchorSide | null {
  const epsilon = 0.5

  if (Math.abs(currentPoint.x - leftX(status)) <= epsilon) {
    return 'left'
  }

  if (Math.abs(currentPoint.x - rightX(status)) <= epsilon) {
    return 'right'
  }

  if (Math.abs(currentPoint.y - topY(status)) <= epsilon) {
    return 'top'
  }

  if (Math.abs(currentPoint.y - bottomY(status)) <= epsilon) {
    return 'bottom'
  }

  return null
}

function pointDirection(fromPoint: GraphPoint, toPoint: GraphPoint): AnchorSide {
  const deltaX = toPoint.x - fromPoint.x
  const deltaY = toPoint.y - fromPoint.y

  if (Math.abs(deltaX) >= Math.abs(deltaY)) {
    return deltaX >= 0 ? 'right' : 'left'
  }

  return deltaY >= 0 ? 'bottom' : 'top'
}

function sourceSideForEdge(edge: GraphEdge): AnchorSide {
  const routePoints = edge.routePoints ?? []
  const firstPoint = routePoints[0]

  if (firstPoint) {
    return (
      pointSideForStatus(edge.from, firstPoint) ??
      pointDirection(nodeCenter(edge.from), routePoints[1] ?? firstPoint)
    )
  }

  return pointDirection(nodeCenter(edge.from), nodeCenter(edge.to))
}

function targetSideForEdge(edge: GraphEdge): AnchorSide {
  const routePoints = edge.routePoints ?? []
  const lastPoint = routePoints[routePoints.length - 1]

  if (lastPoint) {
    return (
      pointSideForStatus(edge.to, lastPoint) ??
      pointDirection(nodeCenter(edge.to), routePoints[routePoints.length - 2] ?? lastPoint)
    )
  }

  return pointDirection(nodeCenter(edge.to), nodeCenter(edge.from))
}

function transitionStart(fromStatus: ShipmentStatus | null, toStatus: ShipmentStatus): GraphPoint {
  if (!fromStatus) {
    return {
      x: Math.max(26, graphNodePositions[toStatus].x - 92),
      y: graphNodePositions[toStatus].y + nodeHeight / 2,
    }
  }

  return nodeCenter(fromStatus)
}

function compactPathPoints(points: GraphPoint[]) {
  return points.filter((currentPoint, index, allPoints) => {
    if (index === 0) {
      return true
    }

    const previousPoint = allPoints[index - 1]
    return currentPoint.x !== previousPoint.x || currentPoint.y !== previousPoint.y
  })
}

function midpoint(fromPoint: GraphPoint, toPoint: GraphPoint): GraphPoint {
  return point((fromPoint.x + toPoint.x) / 2, (fromPoint.y + toPoint.y) / 2)
}

function buildTransitionPoints(transition: SimulatorGraphTransition) {
  const start = transitionStart(transition.fromStatus, transition.toStatus)
  const end = nodeCenter(transition.toStatus)

  const routePoints = transition.fromStatus
    ? graphEdgeLookup.get(`${transition.fromStatus}:${transition.toStatus}`)?.routePoints
    : undefined

  const points = compactPathPoints(
    routePoints?.length ? [start, ...routePoints, end] : [start, end],
  )

  if (points.length === 2) {
    return [points[0], midpoint(points[0], points[1]), points[1]]
  }

  return points
}

function buildTransitionMotionFrames(transition: SimulatorGraphTransition) {
  const points = buildTransitionPoints(transition)

  if (points.length === 0) {
    const end = nodeCenter(transition.toStatus)

    return {
      x: [end.x - graphTokenRadius],
      y: [end.y - graphTokenRadius],
      times: [0],
    }
  }

  let totalLength = 0
  const cumulativeLengths = [0]

  for (let index = 1; index < points.length; index += 1) {
    const previousPoint = points[index - 1]
    const currentPoint = points[index]

    totalLength += Math.hypot(currentPoint.x - previousPoint.x, currentPoint.y - previousPoint.y)
    cumulativeLengths.push(totalLength)
  }

  const times =
    totalLength === 0
      ? points.map((_, index) => index / Math.max(points.length - 1, 1))
      : cumulativeLengths.map((length) => length / totalLength)

  return {
    x: points.map((currentPoint) => currentPoint.x - graphTokenRadius),
    y: points.map((currentPoint) => currentPoint.y - graphTokenRadius),
    times,
  }
}

function buildTransitionOpacityKeyframes(pointCount: number) {
  if (pointCount <= 1) {
    return [0.95]
  }

  return Array.from({ length: pointCount }, (_, index) => {
    if (index === 0 || index === pointCount - 1) {
      return 0
    }

    return 1
  })
}

function buildTransitionScaleKeyframes(pointCount: number) {
  if (pointCount <= 1) {
    return [1]
  }

  return Array.from({ length: pointCount }, (_, index) => {
    if (index === 0) {
      return 0.86
    }

    if (index === pointCount - 1) {
      return 0.92
    }

    return 1
  })
}

function countForStatus(
  status: ShipmentStatus,
  activeCounts: Record<ShipmentStatus, number>,
  completedCounts: Record<ShipmentStatus, number>,
) {
  return terminalStatuses.has(status)
    ? Number(completedCounts[status] ?? 0)
    : Number(activeCounts[status] ?? 0)
}

function ShipmentStateNode({ data }: NodeProps<ShipmentGraphNode>) {
  return (
    <div className="relative flex size-full rounded-xl bg-primary text-white">
      {graphHandleSides.map((side) => (
        <Fragment key={side}>
          <Handle
            id={sourceHandleId(side)}
            type="source"
            position={anchorPositions[side]}
            className="pointer-events-none size-2.5! border-0! bg-transparent! opacity-0!"
            isConnectable={false}
          />
          <Handle
            id={targetHandleId(side)}
            type="target"
            position={anchorPositions[side]}
            className="pointer-events-none size-2.5! border-0! bg-transparent! opacity-0!"
            isConnectable={false}
          />
        </Fragment>
      ))}

      <div className="grid h-full w-full place-content-center justify-items-center gap-1 text-center">
        <div className="mx-auto inline-flex size-8 items-center justify-center rounded-full bg-white text-primary text-xs font-extrabold">
          {data.count}
        </div>
        <div className="text-xs font-bold leading-[1.2]">{statusLabels[data.status]}</div>
      </div>
    </div>
  )
}

function ShipmentStateEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  markerEnd,
  data,
}: EdgeProps<ShipmentGraphEdge>) {
  const path = buildEdgePath({
    sourceX,
    sourceY,
    routePoints: data?.routePoints,
    targetX,
    targetY,
  })

  return (
    <BaseEdge
      id={id}
      path={path}
      markerEnd={markerEnd}
      style={{ strokeWidth: 2, stroke: 'oklch(59.6% 0.145 163.225)', markerEnd: 'oklch(59.6% 0.145 163.225)' }}
      interactionWidth={0}
    />
  )
}

const nodeTypes = {
  'shipment-status': ShipmentStateNode,
}

const edgeTypes = {
  'shipment-status-edge': ShipmentStateEdge,
}

function buildEdgePath({
  sourceX,
  sourceY,
  routePoints,
  targetX,
  targetY,
}: {
  sourceX: number
  sourceY: number
  routePoints?: GraphPoint[]
  targetX: number
  targetY: number
}) {
  const points = compactPathPoints(
    routePoints?.length ? routePoints : [point(sourceX, sourceY), point(targetX, targetY)],
  )

  return points
    .map((currentPoint, index) => `${index === 0 ? 'M' : 'L'} ${currentPoint.x} ${currentPoint.y}`)
    .join(' ')
}

export type SimulatorGraphTransition = {
  id: string
  reference: string
  fromStatus: ShipmentStatus | null
  toStatus: ShipmentStatus
}

export function SimulatorStateGraph({
  activeCounts,
  completedCounts,
  transitions,
}: {
  activeCounts: Record<ShipmentStatus, number>
  completedCounts: Record<ShipmentStatus, number>
  transitions: SimulatorGraphTransition[]
}) {
  const prefersReducedMotion = useReducedMotion()

  const nodes: ShipmentGraphNode[] = graphStatuses.map((status) => ({
    id: status,
    type: 'shipment-status',
    position: graphNodePositions[status],
    data: {
      status,
      count: countForStatus(status, activeCounts, completedCounts),
    },
    draggable: false,
    selectable: false,
    focusable: false,
    style: {
      width: nodeWidth,
      height: nodeHeight,
    },
  }))

  const edges: ShipmentGraphEdge[] = graphEdges.map((edge) => ({
    id: `${edge.from}-${edge.to}`,
    type: 'shipment-status-edge',
    source: edge.from,
    target: edge.to,
    sourceHandle: sourceHandleId(sourceSideForEdge(edge)),
    targetHandle: targetHandleId(targetSideForEdge(edge)),
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color: graphMarkerColor,
      width: 18,
      height: 18,
    },
    interactionWidth: 0,
    selectable: false,
    focusable: false,
    data: {
      routePoints: edge.routePoints,
    },
  }))

  return (
    <section>
      <Card className="overflow-hidden border border-white/10 bg-white/90 shadow-xl shadow-black/5">
        <CardHeader>
          <CardTitle>Shipment State Graph</CardTitle>
          <CardDescription>
            Every workflow state is plotted as a fixed graph with directional paths, live or
            completed counts, and moving shipment tokens when simulator events change status.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="overflow-x-auto pb-2">
            <div className={graphStageClassName}>
              <ReactFlow
                className={graphFlowClassName}
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                edgeTypes={edgeTypes}
                minZoom={0.8}
                maxZoom={1.35}
                zoomOnScroll
                zoomOnPinch
                zoomOnDoubleClick={false}
                panOnDrag
                panOnScroll={false}
                selectionOnDrag={false}
                elementsSelectable={false}
                nodesDraggable={false}
                nodesConnectable={false}
                edgesReconnectable={false}
                nodesFocusable={false}
                edgesFocusable={false}
                deleteKeyCode={null}
                aria-label="Shipment state graph"
              >
                <Background
                  id="simulator-state-graph-lines"
                  variant={BackgroundVariant.Lines}
                  gap={40}
                  lineWidth={1}
                  color="rgba(148, 163, 184, 0.16)"
                />
                <Controls
                  position="bottom-right"
                  showInteractive={false}
                  fitViewOptions={{ padding: 0.12 }}
                  className={graphControlsClassName}
                />

                <ViewportPortal>
                  <AnimatePresence>
                    {transitions.map((transition, index) => {
                      const motionFrames = buildTransitionMotionFrames(transition)
                      const pointCount = motionFrames.x.length

                      return (
                        <motion.div
                          key={transition.id}
                          className={graphTokenClassName}
                          title={transition.reference}
                          initial={{
                            x: motionFrames.x[0],
                            y: motionFrames.y[0],
                            opacity: prefersReducedMotion ? 0.95 : 0,
                            scale: prefersReducedMotion ? 1 : 0.86,
                          }}
                          animate={
                            prefersReducedMotion
                              ? {
                                  x: motionFrames.x[pointCount - 1],
                                  y: motionFrames.y[pointCount - 1],
                                  opacity: 0.95,
                                  scale: 1,
                                }
                              : {
                                  x: motionFrames.x,
                                  y: motionFrames.y,
                                  opacity: buildTransitionOpacityKeyframes(pointCount),
                                  scale: buildTransitionScaleKeyframes(pointCount),
                                }
                          }
                          exit={{ opacity: 0 }}
                          transition={{
                            duration: prefersReducedMotion ? 0.1 : 1.6,
                            delay: prefersReducedMotion ? 0 : index * 0.06,
                            ease: 'linear',
                            times: prefersReducedMotion ? undefined : motionFrames.times,
                          }}
                        >
                          <Package />
                        </motion.div>
                      )
                    })}
                  </AnimatePresence>
                </ViewportPortal>
              </ReactFlow>
            </div>
          </div>
        </CardContent>
      </Card>
    </section>
  )
}
