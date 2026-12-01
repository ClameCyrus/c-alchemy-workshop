// Collect compiled Vue styles for the workshop's shadow roots, in import order.
module.exports.pitch = function (remainingRequest) {
  const request = this.utils.contextify(this.context, '!!' + remainingRequest);
  const registry = this.utils.contextify(this.context, require.resolve('../src/workshop-surface.ts'));
  return `import css from ${JSON.stringify(request)};
    import { registerWorkshopStyle } from ${JSON.stringify(registry)};
    registerWorkshopStyle(css.toString());`;
};
