"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OVERLAY_SIMPLIFICATION_VERSION = exports.OVERLAY_PRIORITY_ENGINE_VERSION = void 0;
exports.simplifyOverlayAnnotations = simplifyOverlayAnnotations;
exports.getOverlayPriority = getOverlayPriority;
exports.OVERLAY_PRIORITY_ENGINE_VERSION = 'OverlayPriorityEngine.v1';
exports.OVERLAY_SIMPLIFICATION_VERSION = 'OverlaySimplification.v1';
const DEFAULT_BUDGET = {
    maxAnnotations: 9,
    maxLabels: 4,
    maxBoxes: 2,
    maxStructureMarkers: 2,
    maxLiquidityObjects: 2,
};
function simplifyOverlayAnnotations(annotations, budget = {}) {
    const mergedBudget = {
        ...DEFAULT_BUDGET,
        ...budget,
    };
    const originalAnnotationCount = annotations.length;
    const labeledAnnotations = annotations.map((annotation, index) => ({
        annotation,
        index,
        priority: getOverlayPriority(annotation),
    }));
    const byTypeCounts = {
        labels: labeledAnnotations.filter(item => item.annotation.type === 'label').length,
        boxes: labeledAnnotations.filter(item => item.annotation.type === 'orderBlock' || item.annotation.type === 'fvg').length,
        structureMarkers: labeledAnnotations.filter(item => item.annotation.type === 'bosArrow').length,
        liquidityObjects: labeledAnnotations.filter(item => item.annotation.type === 'premiumDiscount').length,
    };
    const dedupeKeys = new Set();
    const labelUsage = new Map();
    const suppressedLabelIndices = new Set();
    const retained = [...labeledAnnotations].sort((a, b) => a.priority - b.priority || a.index - b.index);
    const keepFlags = new Map();
    const decisionLog = [];
    const warnings = [];
    for (const item of retained) {
        keepFlags.set(item.index, true);
    }
    const applyHidden = (index, reason) => {
        if (keepFlags.get(index) !== false) {
            keepFlags.set(index, false);
            const item = labeledAnnotations[index];
            decisionLog.push({
                action: 'hidden',
                annotationType: item.annotation.type,
                priority: item.priority,
                reason,
                label: getOverlayLabel(item.annotation),
            });
        }
    };
    const shouldKeepLabel = (annotation) => {
        if (annotation.type === 'priceLine' && annotation.label) {
            const count = labelUsage.get(annotation.label) ?? 0;
            if (count > 0)
                return false;
            labelUsage.set(annotation.label, count + 1);
        }
        return true;
    };
    for (const item of retained) {
        const label = getOverlayLabel(item.annotation);
        const type = item.annotation.type;
        if (label && type === 'priceLine' && !shouldKeepLabel(item.annotation)) {
            decisionLog.push({
                action: 'deduplicated',
                annotationType: type,
                priority: item.priority,
                reason: 'Duplicate price line label removed to reduce clutter.',
                label,
            });
            suppressedLabelIndices.add(item.index);
            keepFlags.set(item.index, true);
            continue;
        }
        if (type === 'label') {
            const key = `${type}:${label}`;
            if (dedupeKeys.has(key)) {
                applyHidden(item.index, 'Duplicate label removed to reduce annotation density.');
                continue;
            }
            dedupeKeys.add(key);
        }
    }
    enforceBudget('label', mergedBudget.maxLabels, labeledAnnotations, keepFlags, decisionLog, applyHidden);
    enforceBudget('box', mergedBudget.maxBoxes, labeledAnnotations, keepFlags, decisionLog, applyHidden);
    enforceBudget('structureMarker', mergedBudget.maxStructureMarkers, labeledAnnotations, keepFlags, decisionLog, applyHidden);
    enforceBudget('liquidityObject', mergedBudget.maxLiquidityObjects, labeledAnnotations, keepFlags, decisionLog, applyHidden);
    enforceBudget('annotation', mergedBudget.maxAnnotations, labeledAnnotations, keepFlags, decisionLog, applyHidden);
    const simplifiedAnnotations = labeledAnnotations
        .filter(item => keepFlags.get(item.index) !== false)
        .map(item => sanitizeAnnotation(item.annotation, item.index, item.priority, suppressedLabelIndices));
    const hiddenAnnotations = originalAnnotationCount - simplifiedAnnotations.length;
    const hiddenLabels = decisionLog.filter(entry => entry.action === 'hidden' && entry.label).length
        + decisionLog.filter(entry => entry.action === 'deduplicated' && entry.label).length;
    const visiblePriorityRatio = simplifiedAnnotations.length === 0
        ? 0
        : round4(simplifiedAnnotations.reduce((sum, annotation) => sum + getOverlayPriority(annotation), 0) / (simplifiedAnnotations.length * 3));
    const priorityCoverage = originalAnnotationCount === 0 ? 0 : round4(simplifiedAnnotations.length / originalAnnotationCount);
    const overlayDensity = round4(simplifiedAnnotations.length / Math.max(1, mergedBudget.maxAnnotations));
    const clutterScore = round4(Math.min(100, (hiddenAnnotations * 8) + Math.max(0, simplifiedAnnotations.length - mergedBudget.maxAnnotations) * 6 + Math.max(0, byTypeCounts.labels - mergedBudget.maxLabels) * 5));
    const hierarchyScore = round4(Math.max(0, Math.min(100, 100 - clutterScore + (visiblePriorityRatio * 20))));
    if (hiddenAnnotations > 0)
        warnings.push('Overlay annotation budget exceeded; low priority items were hidden.');
    if (hiddenLabels > 0)
        warnings.push('Duplicate or low priority labels were removed.');
    if (simplifiedAnnotations.some(annotation => annotation.type === 'label'))
        warnings.push('Label layout was simplified for readability.');
    return {
        version: exports.OVERLAY_SIMPLIFICATION_VERSION,
        priorityEngineVersion: exports.OVERLAY_PRIORITY_ENGINE_VERSION,
        originalAnnotationCount,
        annotations: simplifiedAnnotations,
        decisionLog,
        metrics: {
            overlayDensity,
            priorityCoverage,
            hiddenAnnotations,
            hiddenLabels,
            visiblePriorityRatio,
            clutterScore,
            hierarchyScore,
        },
        warnings,
    };
}
function enforceBudget(category, limit, items, keepFlags, decisionLog, applyHidden) {
    const categoryItems = items.filter(item => keepFlags.get(item.index) !== false && matchesCategory(item.annotation, category));
    if (categoryItems.length <= limit)
        return;
    const overflow = categoryItems
        .sort((a, b) => a.priority - b.priority || a.index - b.index)
        .slice(limit);
    for (const item of overflow) {
        applyHidden(item.index, `Priority budget exceeded for ${category}.`);
    }
}
function matchesCategory(annotation, category) {
    if (category === 'annotation')
        return true;
    if (category === 'label')
        return annotation.type === 'label' || annotation.type === 'priceLine';
    if (category === 'box')
        return annotation.type === 'orderBlock' || annotation.type === 'fvg';
    if (category === 'structureMarker')
        return annotation.type === 'bosArrow';
    if (category === 'liquidityObject')
        return annotation.type === 'premiumDiscount';
    return false;
}
function sanitizeAnnotation(annotation, index, priority, suppressedLabelIndices) {
    if (annotation.type !== 'priceLine')
        return annotation;
    if (!annotation.label)
        return annotation;
    if (priority <= 1)
        return annotation;
    if (suppressedLabelIndices.has(index)) {
        const { label: _label, ...rest } = annotation;
        return rest;
    }
    return annotation;
}
function getOverlayPriority(annotation) {
    switch (annotation.type) {
        case 'orderBlock':
        case 'fvg':
        case 'bosArrow':
            return 1;
        case 'priceLine':
            return isPrimaryPriceLabel(annotation.label) ? 1 : 2;
        case 'premiumDiscount':
            return 2;
        case 'label':
            return isStoryLabel(annotation.text) ? 2 : 3;
        default:
            return 3;
    }
}
function getOverlayLabel(annotation) {
    switch (annotation.type) {
        case 'priceLine':
            return annotation.label;
        case 'orderBlock':
        case 'fvg':
        case 'bosArrow':
            return annotation.label;
        case 'label':
            return annotation.text;
        default:
            return undefined;
    }
}
function isPrimaryPriceLabel(label) {
    if (!label)
        return false;
    return label === 'ANLIK FİYAT'
        || label === 'FİYAT'
        || label === 'GİRİŞ'
        || label === 'GİRİŞ ÜST'
        || label === 'GİRİŞ ALT';
}
function isStoryLabel(text) {
    if (!text)
        return false;
    return text.includes('1M')
        || text.includes('15M')
        || text.includes('1H')
        || text.includes('HTF')
        || text.includes('KURULUM')
        || text.includes('YÜRÜTME');
}
function round4(value) {
    return Math.round(value * 10000) / 10000;
}
