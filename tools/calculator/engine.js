"use strict";

const CalcEngine = (() => {
  const zero = JSBI.BigInt(0);
  const one = JSBI.BigInt(1);
  const two = JSBI.BigInt(2);
  const ten = JSBI.BigInt(10);
  const hundred = JSBI.BigInt(100);
  const resultDigits = 16;

  function isZero(value) {
    return JSBI.equal(value, zero);
  }

  function isNegative(value) {
    return JSBI.lessThan(value, zero);
  }

  function absolute(value) {
    return isNegative(value) ? JSBI.unaryMinus(value) : value;
  }

  function fraction(numerator, denominator = one) {
    if (isZero(denominator)) throw new Error("Cannot divide by zero.");
    if (isZero(numerator)) return [zero, one];
    let a = absolute(numerator);
    let b = absolute(denominator);
    while (!isZero(b)) {
      const remainder = JSBI.remainder(a, b);
      a = b;
      b = remainder;
    }
    const divisor = isNegative(denominator) ? JSBI.unaryMinus(a) : a;
    return [JSBI.divide(numerator, divisor), JSBI.divide(denominator, divisor)];
  }

  function scaleFor(places) {
    return JSBI.exponentiate(ten, JSBI.BigInt(places));
  }

  function decimal(text) {
    const [whole, decimals = ""] = text.split(".");
    return fraction(JSBI.BigInt(whole + decimals), scaleFor(decimals.length));
  }

  function operate(left, operator, right) {
    const [a, b] = left;
    const [c, d] = right;
    if (operator === "*") return fraction(JSBI.multiply(a, c), JSBI.multiply(b, d));
    if (operator === "/") return fraction(JSBI.multiply(a, d), JSBI.multiply(b, c));

    const first = JSBI.multiply(a, d);
    const second = JSBI.multiply(c, b);
    const denominator = JSBI.multiply(b, d);
    if (operator === "+") return fraction(JSBI.add(first, second), denominator);
    if (operator === "-") return fraction(JSBI.subtract(first, second), denominator);
    throw new Error("Invalid operation.");
  }

  function format(value, places = resultDigits, fixed = false) {
    const [numerator, denominator] = value;
    const scale = scaleFor(places);
    const scaled = JSBI.multiply(absolute(numerator), scale);
    const quotient = JSBI.divide(scaled, denominator);
    const remainder = JSBI.remainder(scaled, denominator);
    const roundUp = JSBI.greaterThanOrEqual(JSBI.multiply(remainder, two), denominator);
    const magnitude = roundUp ? JSBI.add(quotient, one) : quotient;
    const whole = JSBI.divide(magnitude, scale).toString();
    if (whole.length > 24) throw new Error("Result exceeds 24 digits.");
    let part = JSBI.remainder(magnitude, scale).toString().padStart(places, "0");
    if (!fixed) part = part.replace(/0+$/, "");
    const sign = isNegative(numerator) && !isZero(magnitude) ? "-" : "";
    return sign + whole + (part ? "." + part : "");
  }

  function evaluate(tokens) {
    let total = [zero, one];
    let connector = "+";
    let term;
    for (let i = 0; i < tokens.length; i += 2) {
      const operand = tokens[i];
      const operator = tokens[i - 1];
      let value = decimal(operand.text);
      if (operand.percent) value = fraction(value[0], JSBI.multiply(value[1], hundred));
      if (operator === "*" || operator === "/") {
        term = operate(term, operator, value);
      } else {
        if (term) total = operate(total, connector, term);
        connector = operator || "+";
        term = operand.percent && i > 0 ? operate(total, "*", value) : value;
      }
    }
    return format(term ? operate(total, connector, term) : total);
  }

  function calculateBusiness(tool, amount, rate) {
    const base = decimal(amount);
    const [rateNumerator, rateDenominator] = decimal(rate);
    const ratio = fraction(rateNumerator, JSBI.multiply(rateDenominator, hundred));
    const unit = [one, one];
    let result;
    switch (tool) {
      case "add-tax":
      case "markup":
        result = operate(base, "*", operate(unit, "+", ratio));
        break;
      case "remove-tax":
        result = operate(base, "/", operate(unit, "+", ratio));
        break;
      case "discount":
        result = operate(base, "*", operate(unit, "-", ratio));
        break;
      case "margin":
        result = operate(base, "/", operate(unit, "-", ratio));
        break;
      default:
        throw new Error("Choose a calculation type.");
    }
    const total = format(result, 2, true);
    const deduct = tool === "discount" || tool === "remove-tax";
    const signedDifference = operate(decimal(total), "-", base);
    const difference = deduct ? [JSBI.unaryMinus(signedDifference[0]), signedDifference[1]] : signedDifference;
    return { total, difference: format(difference, 2, true) };
  }

  function splitGST(tax) {
    const half = format(operate(decimal(tax), "/", [two, one]), 2, true);
    const remainder = format(operate(decimal(tax), "-", decimal(half)), 2, true);
    return [half, remainder];
  }

  function group(text) {
    const [whole, decimals] = text.split(".");
    const cleanWhole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",").replace(/^-/, "−");
    return cleanWhole + (decimals === undefined ? "" : "." + decimals);
  }

  return {
    evaluate, calculateBusiness, splitGST, group,
    combine: (left, operator, right) => format(operate(decimal(left), operator, decimal(right)))
  };
})();
