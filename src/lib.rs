use napi::bindgen_prelude::{BufferSlice, Either};
use napi::{Env, Error, JsString, Result, Status};
use napi_derive::napi;
use sonic_rs::PointerNode;

#[napi]
pub fn extract_raw<'env>(
    env: &'env Env,
    path: Vec<Either<String, f64>>,
    input: BufferSlice<'_>,
) -> Result<JsString<'env>> {
    let path = path
        .into_iter()
        .map(|segment| match segment {
            Either::A(key) => Ok(PointerNode::from(key.as_str())),
            Either::B(index)
                if index.fract() == 0.0 && (0.0..=u32::MAX as f64).contains(&index) =>
            {
                Ok(PointerNode::from(index as usize))
            }
            Either::B(_) => Err(Error::new(
                Status::InvalidArg,
                "Array index must be an integer between 0 and 4294967295",
            )),
        })
        .collect::<Result<Vec<_>>>()?;

    let value =
        sonic_rs::get(input.as_ref(), &path).map_err(|err| Error::from_reason(err.to_string()))?;
    env.create_string(value.as_raw_str())
}
