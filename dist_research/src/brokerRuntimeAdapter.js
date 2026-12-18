"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BrokerRuntimeAdapter = void 0;
const runtimeItemFactory_1 = require("./runtimeItemFactory");
class BrokerRuntimeAdapter {
    adapterType = 'BROKER';
    prepare(item, context, policy) {
        return (0, runtimeItemFactory_1.createRuntimeItem)({
            item,
            context,
            policy,
            adapter: this.adapterType,
            runtimeStatus: 'BLOCKED',
            reasonCode: 'BROKER_RUNTIME_RESERVED',
            reasonMessage: 'Broker runtime is reserved. Sprint 9 performs no broker execution.',
        });
    }
}
exports.BrokerRuntimeAdapter = BrokerRuntimeAdapter;
