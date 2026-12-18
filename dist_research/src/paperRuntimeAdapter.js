"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaperRuntimeAdapter = void 0;
const runtimeItemFactory_1 = require("./runtimeItemFactory");
class PaperRuntimeAdapter {
    adapterType = 'PAPER';
    prepare(item, context, policy) {
        return (0, runtimeItemFactory_1.createRuntimeItem)({
            item,
            context,
            policy,
            adapter: this.adapterType,
            runtimeStatus: 'PREPARED',
            reasonCode: 'PAPER_ACTION_PREPARED',
            reasonMessage: 'Plan-only action prepared for paper runtime. No execution was performed.',
        });
    }
}
exports.PaperRuntimeAdapter = PaperRuntimeAdapter;
