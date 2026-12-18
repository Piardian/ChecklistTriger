"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SimulationRuntimeAdapter = void 0;
const runtimeItemFactory_1 = require("./runtimeItemFactory");
class SimulationRuntimeAdapter {
    adapterType = 'SIMULATION';
    prepare(item, context, policy) {
        return (0, runtimeItemFactory_1.createRuntimeItem)({
            item,
            context,
            policy,
            adapter: this.adapterType,
            runtimeStatus: 'PREPARED',
            reasonCode: 'SIMULATION_ACTION_PREPARED',
            reasonMessage: 'Plan-only action prepared for simulation runtime. No execution was performed.',
        });
    }
}
exports.SimulationRuntimeAdapter = SimulationRuntimeAdapter;
