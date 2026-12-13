import { renderHook, act } from "@testing-library/react";
import { useDebounce } from "../../src/hooks/useDebounce";

describe("useDebounce", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("returns the initial value immediately and delays updates until after the timeout", () => {
    const { result, rerender } = renderHook(
      ({ value, delay }) => useDebounce(value, delay),
      { initialProps: { value: "react", delay: 300 } }
    );

    expect(result.current).toBe("react");

    rerender({ value: "react router", delay: 300 });
    expect(result.current).toBe("react");

    act(() => {
      jest.advanceTimersByTime(299);
    });
    expect(result.current).toBe("react");

    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(result.current).toBe("react router");
  });

  it("resets the debounce timer on rapid consecutive updates", () => {
    const { result, rerender } = renderHook(
      ({ value }) => useDebounce(value, 350),
      { initialProps: { value: "a" } }
    );

    rerender({ value: "ab" });
    act(() => {
      jest.advanceTimersByTime(200);
    });

    rerender({ value: "abc" });
    act(() => {
      jest.advanceTimersByTime(200);
    });
    expect(result.current).toBe("a");

    act(() => {
      jest.advanceTimersByTime(150);
    });
    expect(result.current).toBe("abc");
  });
});
